import {P} from './studio-events.js?v=32';
import {blessingPicker} from './studio-buff-grid.js?v=32';
import {buffSlots,campLimit} from './studio-coverage.js?v=21';
import {priestMana} from './priest-buffs.js?v=32';
import {partyAuras,partyAurasFor,partyPreview} from './studio-parties.js?v=32';

const members=(plan,g)=>P.map((_,i)=>i).filter(i=>plan.groups[i]===g);
const colors=i=>'var(--'+P[i].color+')';
const link=(act,label)=>'<button type="button" class="link" data-act="'+act+'">'+label+'</button>';
const option=(id,label,current)=>'<option value="'+id+'"'+(id===current?' selected':'')+'>'+label+'</option>';
const groupCount=(n,max)=>'<span class="gp-capacity" aria-hidden="true">'+Array.from({length:max},(_,i)=>'<i'+(i<n?' class="filled"':'')+'></i>').join('')+'</span>';

function playerRow(plan,i,who,{avatar,icon}){
 const p=P[i];
 return '<div class="gp-member gp-columns" data-member="'+i+'" style="--c:'+colors(i)+'">'+
  '<button class="gp-player" type="button" data-act="person:'+i+'" aria-pressed="'+(i===who)+'" draggable="true" data-drag="'+i+'" aria-label="Open profile for '+p.name+', '+p.spec+', '+p.job+'" title="'+p.spec+' · Open profile">'+
  '<i class="gp-grip" aria-hidden="true"></i>'+avatar(i)+'<span><b class="pname">'+p.name+'</b><small>'+p.job+'</small></span></button>'+
  blessingPicker(plan,i)+
  '<button type="button" class="gp-change" data-act="partyPick:'+i+'" aria-haspopup="dialog" aria-label="Move or swap '+p.name+'" title="Move or swap '+p.name+'">'+icon('swap',17)+'</button></div>';
}

function groupCard(plan,g,who,tools){
 const {icon}=tools,ids=members(plan,g);
 const learned=partyAurasFor(plan),count=learned.filter(a=>plan.groups[a.provider]===g).length;
 const empty='<button type="button" class="gp-empty" data-act="partyEmpty:'+g+'" data-group="'+g+'" aria-haspopup="dialog" aria-label="Move a player into Group '+g+'">'+icon('plus',15)+'Open slot</button>';
 return '<section class="gp-card gp-party" aria-label="Group '+g+'">'+
  '<div class="apart gp-heading"><h3>Group '+g+'</h3><span class="row tiny">'+groupCount(ids.length,5)+ids.length+' / 5</span></div>'+
  '<div class="gp-columns gp-labels"><span>Player</span><span>Blessing</span><span>Move</span></div>'+
  '<div class="gp-roster">'+ids.map(i=>playerRow(plan,i,who,tools)).join('')+empty.repeat(5-ids.length)+'</div>'+
  '<div class="apart gp-sub"><h4>Party only</h4><span class="'+(count?'success':'muted')+'">'+count+' / '+partyAuras.length+'</span></div>'+
  partyAuras.map(aura=>{
   const {name,provider,bonus}=aura;
   const source=plan.groups[provider],available=learned.includes(aura),active=available&&g===source;
   return '<div class="gp-aura'+(active?'':' gp-absent')+'" style="--c:'+colors(provider)+'" title="'+bonus+'">'+
    icon(P[provider].symbol,16)+'<span>'+name+'</span><span class="gp-provider">'+
    (active?icon('check',14):icon('minus',14))+(!available?'Talent missing':P[provider].name+(active?'':' in G'+source))+'</span></div>';
  }).join('')+'</section>';
}

function raidCard(plan,{icon}){
 // The same always-on class effects are used by the per-player inspector.
 const shared=buffSlots(plan,0).filter(s=>s.active&&!s.label.startsWith('Party ')&&!s.active.id&&s.active.camp==null);
 const lit=plan.camp[2],used=plan.camp.filter(Boolean).length;
 const assigned=plan.blessings.filter(k=>k!=='none').length;
 return '<section class="gp-card gp-shared" aria-label="Raid coverage"><div>'+
  '<div class="apart gp-heading"><h3>Raid-wide</h3><span class="tiny">Both groups</span></div>'+
  shared.map(({active:a})=>'<div class="gp-wide" title="'+(a.bonus||a.name)+'">'+icon('check',14)+'<span>'+a.name+'</span><small>'+a.provider+'</small></div>').join('')+
  '</div><div class="gp-summary"><div class="apart wrap"><h3>Bongclam’s blessings</h3><span class="tiny">'+assigned+' / '+P.length+'</span></div>'+
  '<p>One per player across both groups.</p>'+link('blessDefault','Restore split')+'</div>'+
  '<div class="gp-summary"><div class="apart"><h3 class="row gap">'+icon('flame',16)+' Campfire</h3><span class="tiny">'+used+' / '+campLimit+'</span></div>'+
  '<p class="'+(lit?'success':'glow')+'">'+(lit?'Intellect filled · Incense Candle +25':'Intellect open · No mage or Incense Candle')+'</p>'+
  link('partyCamp','Edit campfire '+icon('down',13))+'</div></section>';
}

export function partyBoard(plan,who,tools,last){
 const reset=P.some((p,i)=>p.g!==plan.groups[i]);
 return '<div class="apart wrap gp-tools"><p class="tiny">Select a name to edit that player. Drag between groups or use '+tools.icon('swap',15)+' Move to preview changes.</p>'+
  (reset?link('partyReset','Reset groups'):'')+'</div>'+
  (last?'<div class="apart wrap gp-notice" role="status"><span>'+last.message+'</span>'+link('partyUndo','Undo group change')+'</div>':'')+
  '<div class="gp-board">'+[1,2].map(g=>groupCard(plan,g,who,tools)).join('')+raidCard(plan,tools)+'</div>';
}

function changeList(changes,key){
 const rows=partyAuras.map(aura=>{
  const names=changes.filter(c=>c[key].includes(aura)).map(c=>P[c.i].name);
  return names.length?'<li><b>'+aura.name+'</b><span>'+names.join(', ')+'</span></li>':'';
 }).join('');
 const gain=key==='gained';
 return '<div><h3 class="'+(gain?'success':'bad')+'">'+(gain?'+ Gaining':'− Losing')+'</h3>'+
  (rows?'<ul>'+rows+'</ul>':'<p class="tiny">No changes</p>')+'</div>';
}

export function partyDialog(plan,i,target,icon){
 const preview=partyPreview(plan,i,target);
 if(!preview)return '';
 const g=plan.groups[i],swap=target!==-1,stats=priestMana(plan);
 const pick=(key,label,ids,selected)=>'<label>'+label+'<select class="field" data-party="'+key+'">'+
  ids.map(id=>option(id,id===-1?'Open slot':P[id].name,selected)).join('')+'</select></label>';
 const others=members(plan,3-g);
 if(others.length<5)others.unshift(-1);
 const delta=preview.manaDelta;
 return '<h2 id="gp-title">'+(swap?'Swap players':'Move player')+'</h2>'+
  '<div class="gp-pickers">'+pick('from','From Group '+g,members(plan,g),i)+icon(swap?'swap':'arrow',20)+
  pick('to','To Group '+(3-g),others,target)+'</div>'+
  '<div aria-live="polite"><div class="gp-impact">'+changeList(preview.changes,'gained')+changeList(preview.changes,'lost')+'</div>'+
  '<div class="gp-mana">Ronnie · Mana per 5s <b>'+stats.mp5+(delta?' → '+(stats.mp5+delta)+' <span class="'+(delta>0?'success':'bad')+'">('+(delta>0?'+':'−')+Math.abs(delta)+')</span>':stats.fixed?' · Fixed':' · Unchanged')+'</b></div></div>'+
  '<p class="tiny">Only party buffs change. Blessings stay with each player.</p>'+
  '<div class="row gp-actions"><button type="button" class="btn" data-act="partyCancel">Cancel</button>'+
  '<button type="button" class="btn gold" data-act="partyApply">'+(swap?'Apply swap':'Apply move')+'</button></div>';
}
