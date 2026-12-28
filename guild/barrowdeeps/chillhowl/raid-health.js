// Checkpoints come from live player state. Never restart a player at a
// Squall, include a pull after a wipe, or treat a dead player as a survivor.
export function checkpoints(players,slots,windows,end){
 const edges=[];
 for(const {at,end:until} of windows){
  if(at>=end)break;
  edges.push({t:at,open:true},{t:Math.min(until,end),open:false});
 }
 let next=0;
 function advance(t){
  while(next<edges.length&&edges[next].t<=t){
   const edge=edges[next++];
   for(const i of slots){
    const p=players[i];
    if(edge.open){
     if(p.death)continue;
     const w={at:edge.t,end:edges[next].t,entry:p.hp,low:p.hp,exit:null,
      frost:0,shield:0,ve:0,ronnie:0,potion:0,damage:0,death:false,
      beforeVE:p.ve,beforeRonnie:p.ronnie};
     p.squalls.push(w);
     p.window=w;
    }else if(p.window){
     p.window.exit=p.hp;
     p.window=null;
    }
   }
  }
  return edges[next]?.t??Infinity;
 }
 return advance;
}

function median(a){
 if(!a.length)return null;
 a.sort((a,b)=>a-b);
 return Math.round((a[(a.length-1)>>1]+a[a.length>>1])/2);
}
// HP distributions only include players alive when the clock reached the
// window. Fatalities count once per pull, including the partial final window.
export function healthSummary(runs,i,windows,end){
 const base=runs[0].players[i];
 const rows=windows.filter(w=>w.at<end).map(w=>({
  at:w.at,end:Math.min(end,w.end),reached:0,entries:[],lows:[],failures:0,covered:0,
  absorbed:0,ve:0,ronnie:0,shield:0
 }));
 let failures=0;
 for(const r of runs){
  const p=r.players[i];
  for(const [j,w] of p.squalls.entries()){
   const row=rows[j];
   row.entries.push(w.entry);
   row.lows.push(w.low);
   row.reached++;
   if(w.death){row.failures++;failures++}
   if(w.frost>0)row.covered++;
   row.absorbed+=w.frost;
   row.shield+=w.shield;
   row.ve+=w.ve;
   row.ronnie+=w.ronnie;
  }
 }
 const summary=rows.map(({entries,lows,...row})=>{
  const n=row.reached||1;
  return {...row,entry:median(entries),low:median(lows),p10:entries[Math.floor(.1*entries.length)]??null,
   absorbed:row.absorbed/n,ve:row.ve/n,ronnie:row.ronnie/n,shield:row.shield/n};
 });
 return {trials:runs.length,maxHp:base.max,entryPct:null,failures,windows:summary};
}
