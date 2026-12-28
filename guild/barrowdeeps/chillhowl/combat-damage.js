// The hit sample already contains avoidance and mitigation. Adjust the
// positive melee swings once by a paired, same-target tank benchmark.
// Preserve the log's misses, clustering and all non-melee damage.
const armorDivisor=armor=>Math.min(4*(400+85*63),400+85*63+armor);
export function damageBasis(m,i){
 const current=m.combatResults?.[i],reference=m.tankReference?.[i];
 if(!m.assignments||!current||!reference)return 'logs';
 // A separate melee metric excludes self-damage. Never mix different
 // definitions of damage taken between the two benchmarks.
 const key=current.meleeDtps!=null||reference.meleeDtps!=null?'meleeDtps':'dtps';
 if(Number.isFinite(current[key])&&current[key]>0&&Number.isFinite(reference[key])&&reference[key]>0)return key;
 return [current.armor,reference.armor].every(n=>Number.isFinite(n)&&n>=0)?'armor':'logs';
}
export function damageFactor(m,i){
 const basis=damageBasis(m,i);
 if(basis==='logs')return 1;
 const current=m.combatResults[i],reference=m.tankReference[i];
 if(basis==='armor')return armorDivisor(reference.armor)/armorDivisor(current.armor);
 return current[basis]/reference[basis];
}
export function canWall(m,i,t){
 if(t==null)return false;
 if(!m.assignments)return true;
 const equipped=m.tanks.tankAt(Math.max(0,t))===i?m.tankShield:m.dpsShield;
 return !!equipped?.[i];
}
export function futureTank(m,i,t,end){
 if(!m.assignments)return i===1&&t<m.anchors.sm2&&m.anchors.sm2<end||i===3&&m.swap!=null&&t<m.swap;
 return m.assignments.some(s=>s.i===i&&s.at>t&&s.at<end&&s.end>s.at);
}
export function roleHp(m,i,tank,dpsHp){
 const n=tank&&m.combatResults?.[i]?.maxHp;
 return Number.isFinite(n)&&n>0?Math.round(n):dpsHp;
}
// The opener wears the tank set before the pull. At every assignment
// boundary the departing tank returns to their own DPS set.
export function changeSets(m,events,end){
 let from=m.tanks.tankAt(0);
 for(const {at,i} of m.assignments){
  if(at<=0||at>=end||from===i)continue;
  events.push({kind:'gear',t:at,i:from,tank:false,name:'DPS set'},
              {kind:'gear',t:at,i,tank:true,name:'Tank set'});
  from=i;
 }
}
