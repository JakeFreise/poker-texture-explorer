import {P} from './studio-events.js?v=32';
import {partyAuras,partyAurasFor} from './studio-parties.js?v=32';
import {campLimit,buffSlots} from './studio-coverage.js?v=21';
import {coverageGrid,campPanel} from './studio-support.js?v=32';
import {blessingPicker} from './studio-buff-grid.js?v=32';
import {tierOf,tierChoices} from './studio-tiers.js?v=22';
import {sections,loadout} from './studio-consumes.js?v=32';
import {staticSlots} from './studio-timers.js?v=32';
import {supplySelect} from './consume-controls.js?v=32';

const esc=x=>String(x??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const num=x=>Math.round(x).toLocaleString('en-US');
const button=(act,text,css='link',attributes='')=>'<button type="button" data-act="'+act+'" class="'+css+'" '+attributes+'>'+text+'</button>';
const tabs=(label,actions,selected,act)=>'<div class="rg-tabs" role="group" aria-label="'+label+'">'+
 actions.map(([key,name])=>button(act+':'+key,name,'rg-tab','aria-pressed="'+(selected===key)+'"')).join('')+'</div>';

function party(plan,m,g,{avatar,icon,roleName}){
 const ids=P.flatMap((_,i)=>plan.groups[i]===g?[i]:[]);
 const auras=partyAurasFor(plan).filter(a=>ids.includes(a.provider));
 const summary=auras.length+'/'+partyAuras.length+' party buffs';
 const members=ids.map(i=>{
  const p=P[i];
  const meta=i===6?'Healer':num(m.rates[i])+' DPS';
  return '<div class="gp-member rg-player" data-member="'+i+'" style="--c:var(--'+p.color+')">'+
   '<button type="button" class="rg-person" data-act="person:'+i+'" data-drag="'+i+'" draggable="true" title="'+p.spec+' · '+roleName(m,i)+'" aria-label="Edit '+p.name+', '+p.spec+'">'+
   avatar(i)+'<span><b>'+p.name+'</b><small>'+meta+'</small></span></button>'+
   button('partyPick:'+i,icon('swap',15),'gp-change','aria-label="Move or swap '+p.name+'" title="Move or swap" aria-haspopup="dialog"')+'</div>';
 }).join('');
 const open=button('partyEmpty:'+g,icon('plus',14)+'Open slot','gp-empty','data-group="'+g+'" aria-label="Move a raider into group '+g+'" aria-haspopup="dialog"');
 return '<div class="rg-party"><div class="rg-title"><h3>Group '+g+' <small>'+ids.length+'/5</small></h3>'+
  button('support:group'+g,summary,'link','title="'+esc(auras.map(a=>a.name).join(' · '))+'"')+'</div>'+
  '<div class="rg-party-list">'+members+open.repeat(5-ids.length)+'</div></div>';
}

export function raidWorkspace(plan,m,ui,tools,{filter,index,last,grid}){
 const {icon}=tools;
 const sheet=ui.overlay==='consumes'?ui.sheet:'buffs';
 const count=plan.camp.filter(Boolean).length;
 const notice=last?.groups===plan.groups?'<div class="gp-notice apart wrap" role="status">'+last.message+button('partyUndo','Undo group change')+'</div>':'';
 const roster='<section class="panel solo rg-raid bf-page" tabindex="-1"><div class="apart wrap"><div class="row wrap"><h2>Raid roster</h2><span class="tiny">Select a player to edit their build</span></div>'+
  '<div class="row wrap">'+button('support:groups','Group details')+button('raidCamp',icon('flame',15)+' Campfire '+count+'/'+campLimit,'btn','aria-expanded="'+!!ui.campOpen+'"')+'</div></div>'+
  [1,2].map(g=>party(plan,m,g,tools)).join('')+notice+
  (ui.campOpen?campPanel(plan):'')+
  '<div class="rg-switch">'+tabs('Raid grid',[['buffs','Raid buffs'],['static','Consumables'],['timing','Timed consumables']],sheet,'raidSheet')+'</div></section>';
 return roster+(sheet==='buffs'?'<section class="panel solo compare rg-buffs">'+coverageGrid(plan,ui.who,filter,index)+'</section>':grid);
}

export function personalBuffs(plan,i,editGroup){
 const set=loadout(plan,i);
 const buffs=buffSlots(plan,i);
 const groups=sections.map((section,j)=>{
  const list=staticSlots.filter(g=>g.section===j);
  if(!list.length)return '';
  return '<section class="ar-supplies"><h3>'+section+'</h3><div>'+list.map(g=>supplySelect(g,set,i)).join('')+'</div></section>';
 }).join('');
 const kit=tierOf(plan.kit[i]).id;
 const preset='<label>Consumable preset<select class="field" data-field="kit">'+tierChoices.map(([id,name])=>
  '<option value="'+id+'"'+(id===kit?' selected':'')+'>'+name+'</option>').join('')+'</select></label>';
 return '<div class="ar-buffs"><div class="ar-settings">'+editGroup(i)+'<label>Blessing'+blessingPicker(plan,i)+'</label>'+preset+'</div>'+
  '<details><summary>Raid effects · '+buffs.filter(s=>s.active).length+'/'+buffs.length+' filled</summary>'+
  '<div class="ar-effects">'+buffs.map(s=>'<div><small>'+esc(s.label)+'</small><span class="'+(s.active?'':'muted')+'">'+esc(s.active?.name??'Open')+'</span></div>').join('')+'</div>'+
  button('raidSheet:buffs','Manage raid buffs →')+'</details>'+
  '<div class="apart wrap"><h3>Consumable slots</h3>'+button('raidSheet:static','Compare across the raid →')+'</div>'+groups+'</div>';
}

export function profileShell(plan,m,ui,body,{avatar,icon,ready,stat,role,roleName}){
 const i=ui.who,p=P[i];
 const choose='<select class="field" data-field="profile" aria-label="Change player">'+
  P.map((x,k)=>'<option value="'+k+'"'+(k===i?' selected':'')+'>'+x.name+' · G'+plan.groups[k]+'</option>').join('')+'</select>';
 const labels=[['build','Gear'],['talents','Talents'],['rotation','Rotation'],['buffs','Buffs &amp; consumes'],['pot','Timed consumables'],['result','Results']];
 return '<section class="panel solo ar-profile" tabindex="-1" aria-label="'+p.name+' profile"><div class="apart wrap ar-top">'+button('armoryBack','← Back to raid')+choose+'</div>'+
  '<div class="apart wrap ar-head"><div class="row">'+avatar(i,true)+'<div><h2 style="color:var(--'+p.color+')">'+p.name+'</h2><span class="tiny">'+p.spec+' · Group '+plan.groups[i]+' · '+roleName(m,i)+'</span></div></div>'+
  '<div class="row wrap ar-stats">'+stat+'</div>'+
  button('playerSim',icon('play',12)+'Sim '+p.name,'btn gold',ready?'':'disabled')+'</div>'+
  tabs('Player settings',labels,ui.tab,'tab')+
  '<div class="ar-body">'+(ui.combatError?'<p class="bad" role="alert">'+esc(ui.combatError)+'</p>':'')+
  (role?'<div class="ar-role">'+role+'</div>':'')+body+'</div></section>';
}
