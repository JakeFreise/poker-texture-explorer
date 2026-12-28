import {profiles} from './profiles.js?v=1';
import {warrior,paladin,shaman,priest} from './talent-trees.js?v=21';

export const pointLimit=51;
const roster=[warrior,warrior,warrior,paladin,shaman,priest,priest];
export const treesFor=i=>roster[i];
// Ronnie has no imported Armory build. Use a planning baseline of 20/31/0.
export const startingTalents=i=>i===6?'00530203133-03505103030011531':profiles[i].player.talentsString;
export const talentString=(i,plan)=>plan?.talents?.[i]??startingTalents(i);
export function talentRank(i,string=startingTalents(i),name){
 const digits=string.split('-');
 for(const [t,tree] of treesFor(i).entries()){
  const j=tree.talents.findIndex(([label])=>label===name);
  if(j>=0)return Number(digits[t]?.[j]??0);
 }
 return 0;
}

export const encodeTalents=points=>points.map(ranks=>ranks.join('').replace(/0+$/,'')).join('-').replace(/-+$/,'');
export const pointsSpent=ranks=>ranks.reduce((a,b)=>a+b,0);

// Tiers count only earlier rows. A prerequisite may be in the same tier.
// Also check every dependent when refunding a point.
export function treeError({talents},ranks){
 let above=0,total=0,row=-1;
 for(const [j,[name,max,tier,required]] of talents.entries()){
  if(row!==tier){row=tier;above=total}
  if(ranks[j]>max)return name+' allows at most '+max+' points.';
  if(!ranks[j])continue;
  if(above<5*tier)return name+' needs '+(5*tier)+' points in earlier tiers.';
  if(required!=null&&ranks[required]<talents[required][1])
   return name+' requires full ranks in '+talents[required][0]+'.';
  total+=ranks[j];
 }
 return '';
}
export function decodeTalents(i,string){
 const trees=treesFor(i);
 if(!trees||typeof string!=='string'||string.length>60||!/^[0-5]*(?:-[0-5]*){0,2}$/.test(string))
  throw Error('Check the WoWSims talent string.');
 const parts=string.split('-');
 const points=trees.map((tree,t)=>{
  const part=parts[t]??'';
  if(part.length>tree.talents.length)throw Error('Too many talents in '+tree.name+'.');
  const ranks=tree.talents.map((_,j)=>Number(part[j]??0));
  const error=treeError(tree,ranks);
  if(error)throw Error(error);
  return ranks;
 });
 if(pointsSpent(points.flat())>pointLimit)throw Error('Spend at most 51 talent points.');
 return points;
}
export function cleanTalents(raw={}){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid talent builds.');
 const clean={};
 for(const [slot,value] of Object.entries(raw)){
  if(!/^[0-6]$/.test(slot))throw Error('Invalid player for talent build.');
  const i=Number(slot),string=encodeTalents(decodeTalents(i,value));
  if(string!==startingTalents(i))clean[i]=string;
 }
 return clean;
}
