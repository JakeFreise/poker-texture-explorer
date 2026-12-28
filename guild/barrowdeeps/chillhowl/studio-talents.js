import {pointLimit,treesFor,startingTalents,talentString,pointsSpent,treeError,encodeTalents,decodeTalents} from './talents.js?v=21';
export {cleanTalents} from './talents.js?v=21';

// The compact view remembers its selected tree across simulation refreshes.
const activeTree=[],showRequirements=[];

export function talentSummary(i,plan){
 const points=decodeTalents(i,talentString(i,plan));
 return treesFor(i).map(({name},t)=>name+' '+pointsSpent(points[t])).join(' · ');
}

export function editTalent(plan,i,{talent},value){
 const before=talentString(i,plan);
 const points=decodeTalents(i,before);
 let next;
 if(/^tree-[0-2]$/.test(talent)){
  activeTree[i]=Number(talent.at(-1));
  return true;
 }
 if(talent==='requirements'){
  showRequirements[i]=!showRequirements[i];
  return true;
 }
 if(talent==='reset')next=startingTalents(i);
 else if(talent==='code')next=String(value).trim();
 else if(/^clear-[0-2]$/.test(talent)){
  points[Number(talent.at(-1))].fill(0);
  next=encodeTalents(points);
 }else{
  const key=/^rank-([0-2])-(\d{1,2})$/.exec(talent);
  if(!key||points[key[1]][key[2]]==null||!/^\d$/.test(value))return false;
  points[key[1]][key[2]]=Number(value);
  next=encodeTalents(points);
 }
 // Validate before touching the draft. Empty strings mean zero points.
 next=encodeTalents(decodeTalents(i,next));
 if(next===before)return false;
 plan.talents??={};
 if(next===startingTalents(i))delete plan.talents[i];
 else plan.talents[i]=next;
 return true;
}

const button=(key,label,attrs='')=>'<button type="button" class="link" data-talent="'+key+'" '+attrs+'>'+label+'</button>';
function rankPicker(tree,t,ranks,j,free,show){
 const [name,max,tier,required]=tree.talents[j],rank=ranks[j];
 const reason=n=>{
  if(n-rank>free)return 'Free more points first.';
  const trial=ranks.slice();
  trial[j]=n;
  return treeError(tree,trial);
 };
 const reasons=Array.from({length:max+1},(_,n)=>reason(n));
 const locked=reasons.filter(s=>!s).length===1;
 const prereq=required==null?'':'Max '+tree.talents[required][0];
 const hint=locked&&rank?reasons[rank-1]:[tier?(tier*5)+' points above':'',prereq].filter(Boolean).join(' · ');
 const options=reasons.map((error,n)=>'<option value="'+n+'"'+(n===rank?' selected':'')+
  (error?' disabled title="'+error+'"':'')+'>'+n+'/'+max+'</option>').join('');
 const tierStart=tier!==tree.talents[j-1]?.[2];
 return '<label class="tl-rank'+(rank?' learned':'')+(tierStart?' tier':'')+'" title="'+hint+'">'+
  '<span>'+name+(show&&hint?'<small>'+hint+'</small>':'')+'</span><select data-talent="rank-'+t+'-'+j+'" aria-label="'+tree.name+' · '+name+'"'+
  (locked?' disabled':'')+'>'+options+'</select></label>';
}

export function talentPanel(i,plan){
 const trees=treesFor(i),code=talentString(i,plan),points=decodeTalents(i,code);
 const spent=points.map(pointsSpent),used=pointsSpent(spent),free=pointLimit-used;
 const active=activeTree[i]??=spent.indexOf(Math.max(...spent)),show=!!showRequirements[i];
 const tabs=trees.map(({name},t)=>button('tree-'+t,name+' <b>'+spent[t]+'</b>','aria-pressed="'+(t===active)+'"')).join('');
 const columns=trees.map((tree,t)=>'<section class="tl-tree'+(active===t?' current':'')+'">'+
  '<div class="apart"><h3>'+tree.name+' <span class="glow">'+spent[t]+'</span></h3>'+
  button('clear-'+t,'Clear tree','aria-label="Clear '+tree.name+' tree"'+(spent[t]?'':' disabled'))+'</div>'+
  tree.talents.map((_,j)=>rankPicker(tree,t,points[t],j,free,show)).join('')+'</section>').join('');
 return '<div class="tl-editor stack">'+
  '<div class="apart wrap"><div class="row wrap"><b>'+used+'/'+pointLimit+' points</b>'+
  '<span class="'+(free?'glow':'success')+'" role="status">'+(free?free+' available':'Fully allocated')+'</span></div>'+
  '<div class="row wrap">'+button('requirements',show?'Hide requirements':'Show requirements','aria-pressed="'+show+'"')+
  button('reset',i===6?'Restore planning build':'Restore Armory talents',code===startingTalents(i)?'disabled':'')+'</div></div>'+
  '<p class="tiny">'+(i===6?'Ronnie starts with an estimated 20/31/0 build. ':[0,1,3].includes(i)?'Shared by both equipment sets. ':'')+
  'Reduce a rank to free points. Each tier needs 5 more points in the tiers above it. Remove dependent talents first.</p>'+
  '<div class="tl-tabs choose">'+tabs+'</div><div class="tl-trees">'+columns+'</div>'+
  '<label class="label">WoWSims talent string<input class="field" data-talent="code" maxlength="60" spellcheck="false" autocomplete="off" value="'+code+'"></label></div>';
}
