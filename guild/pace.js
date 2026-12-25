// Allocate boss health to effective seconds on target. The forecast never fires a cue.
export function forecast({first=37,go=15,finish=240,executeGain=.25,residual=.15,anchor=null}={}){
  const pulls=Array.from({length:12},(_,i)=>first+i*51);
  function work(t){
    // Avoid double counting if the initial hold overlaps a Squall.
    const out=pulls.reduce((a,q)=>a+Math.max(0,Math.min(t,q+11)-Math.max(go,q)),0);
    return t-(1-residual)*(Math.min(t,go)+out);
  }
  const adjusted=hp=>hp>=20?100-hp:80+(20-hp)/(1+executeGain);
  const rate=anchor?adjusted(anchor.hp)/work(pulls[anchor.index]):adjusted(0)/work(finish);
  const hpAt=t=>{
    const dmg=rate*work(t);
    return Math.max(0,dmg<=80?100-dmg:20-(dmg-80)*(1+executeGain));
  };
  function reaches(pct){
    let a=0,b=600;
    if(hpAt(b)>pct)return Infinity;
    for(let k=0;k<34;k++){
      const mid=(a+b)/2;
      if(hpAt(mid)>pct)a=mid;else b=mid;
    }
    return Math.round(b);
  }
  const phases=pulls.slice(0,4).map((start,i)=>({i,start,smash:start+11,enter:hpAt(start),exit:hpAt(start+11)}));
  return {phases,hpAt,execute:reaches(20),kill:reaches(0),extra:pulls[4]};
}
