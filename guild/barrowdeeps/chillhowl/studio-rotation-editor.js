import {cleanRotation,optionalSpells,priestAttacks,rotationOptions,spellState,thresholdRule} from './combat-rotations.js?v=21';
import {talentRank} from './talents.js?v=21';

// Return a complete replacement so a rejected import or edit never leaves
// the build half changed. Reset restores the selected preset, not gear.
export function editRotation(i,role,pick,field,value,checked){
 const next=cleanRotation(i,role,pick);
 const [action,arg]=field.split(':');
 const id=Number(arg);
 switch(action){
  case 'rotation':return cleanRotation(i,role,{rotation:value,disabled:[]});
  case 'aplReset':return {rotation:next.rotation,disabled:[]};
  case 'spell':{
   const disabled=new Set(next.disabled);
   if(checked)disabled.delete(id);else disabled.add(id);
   next.disabled=[...disabled];
   break;
  }
  case 'threshold':
   if(value==='')delete next.threshold;
   else next.threshold=Number(value);
   break;
  case 'aplUp':
  case 'aplDown':{
   const order=next.order??optionalSpells(i,role,next.rotation).map(s=>s.id);
   const j=order.indexOf(id),k=j+(action==='aplUp'?-1:1);
   if(j<0||k<0||k>=order.length)return next;
   [order[j],order[k]]=[order[k],order[j]];
   next.order=order;
   break;
  }
  default:throw Error('Choose a rotation control.');
 }
 return cleanRotation(i,role,next);
}

const option=(id,label,current)=>'<option value="'+id+'"'+(id===current?' selected':'')+'>'+label+'</option>';
function resourceControl(rule,spells,pick){
 if(!rule)return '';
 const spell=spells.find(s=>s.id===rule.id);
 const disabled=pick.disabled.includes(spell.id);
 const current=pick.threshold??rule.base??'';
 const values=Array.from({length:21},(_,i)=>i*5);
 if(current!==''&&!values.includes(current))values.push(current);
 const unit=rule.unit==='rage'?' rage':'% mana';
 return '<label>'+spell.label+' minimum<select class="field" data-combat="threshold"'+(disabled?' disabled':'')+'>'+
  (rule.base===null?option('','Preset rage rules',current):'')+
  values.sort((a,b)=>a-b).map(n=>option(n,n?n+unit:'When affordable',current)).join('')+'</select></label>';
}
function arrow(up,id,label,disabled){
 const name='Move '+label+(up?' up':' down');
 return '<button type="button" class="sbtn" data-act="apl'+(up?'Up':'Down')+':'+id+'" aria-label="'+name+'" title="'+name+'"'+
  (disabled?' disabled':'')+'><svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+
  (up?'M4 10l4-4 4 4':'M4 6l4 4 4-4')+'"/></svg></button>';
}

export function rotationEditor(i,role,build,settings={}){
 const pick=cleanRotation(i,role,build),id=pick.rotation;
 const options=rotationOptions(i,role);
 const preset=options.find(o=>o.id===id);
 const ids=pick.order??optionalSpells(i,role,id).map(s=>s.id);
 const spells=ids.map(id=>spellState(i,id,settings));
 const rule=thresholdRule(i,role,id);
 const changed=pick.order||pick.disabled.length||pick.threshold!==undefined;
 const last=i===5?priestAttacks.filter(id=>!pick.disabled.includes(id)):[];
 const row=({id,label,reason},j)=>{
  const on=!reason&&!pick.disabled.includes(id);
  const locked=last.length===1&&last[0]===id;
  const hint=reason||(locked?'Keep one damage spell':'');
  return '<li class="'+(on?'':'apl-off')+'"><span class="apl-rank" aria-hidden="true">'+(j+1)+'</span>'+
   '<label><input type="checkbox" data-combat="spell:'+id+'"'+(on?' checked':'')+(hint?' disabled':'')+'>'+
   '<span>'+label+(hint?'<small>'+hint+'</small>':'')+'</span></label>'+
   arrow(true,id,label,j===0)+arrow(false,id,label,j===spells.length-1)+'</li>';
 };
 const noCommand=i===3&&['twist','command'].includes(id)&&!talentRank(i,settings.talentsString,'Seal of Command');
 return '<section class="apl-editor" aria-label="Rotation logic"><div class="apl-fields">'+
  '<label>Rotation preset<select class="field" data-combat="rotation">'+
  options.map(o=>option(o.id,o.label,id)).join('')+'</select></label>'+resourceControl(rule,spells,pick)+'</div>'+
  '<p class="tiny">'+(noCommand?'Seal of Command is untrained. This build uses Seal of Righteousness.':preset.description)+'</p>'+
  '<div class="apart wrap"><h3>Ability priority</h3><button type="button" class="link" data-act="aplReset"'+(changed?'':' disabled')+'>Reset preset</button></div>'+
  '<p class="tiny">WoWSims checks enabled attacks from top to bottom. Cooldowns and opening actions follow the preset.</p>'+
  '<ol class="apl-list">'+spells.map(row).join('')+'</ol></section>';
}
