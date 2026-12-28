import {buffGrid} from './studio-buff-grid.js?v=32';
import {partyBoard} from './studio-group-view.js?v=32';
import {otherSources} from './studio-sources.js?v=21';
import {features,campLimit,campConflict,blessings,blessingOf,buffSlots} from './studio-coverage.js?v=21';
import {priestMana} from './priest-buffs.js?v=32';
import {P} from './studio-events.js?v=32';

const button=(action,label,css='link',attrs='')=>'<button type="button" data-act="'+action+'" class="'+css+'" '+attrs+'>'+label+'</button>';
const effect=(filled,text)=>'<span class="bf-state '+(filled?'success':'glow')+'"><i></i>'+text+'</span>';
export function buffSummary(plan,i){
 const b=blessingOf(plan,i),lit=plan.camp[2];
 return '<div class="apart wrap tiny"><span>'+effect(lit,lit?'Intellect filled':'Intellect open')+' · '+(b==='none'?'No blessing':blessings[b][0])+'</span>'+button('support','Edit buffs')+'</div>';
}
export function campPanel(plan){
 const used=plan.camp.filter(Boolean).length;
 return '<div class="bf-box bf-camp" tabindex="-1"><div class="apart wrap"><h3>Campfire buffs · Both groups</h3><b class="glow">'+used+' / '+campLimit+'</b></div>'+
 '<p class="tiny">Journeyman fire · Set up outside, then sit for 60s. Each feature needs a different contributor with skill 20+ and the recipe.</p>'+
 '<div class="bf-fire">'+features.map(({name,bonus,skill},j)=>{
   const active=plan.camp[j],conflict=campConflict(j),locked=!active&&(conflict||used>=campLimit);
   return '<label class="'+(active?'bf-lit':locked?'bf-blocked':'')+'"><input type="checkbox" data-camp="'+j+'" '+(active?'checked ':'')+(locked?'disabled ':'')+'>'+
    '<span>'+name+'<small>'+bonus+(conflict?' · Replaced by '+conflict:'')+'</small></span><small>'+skill+'</small></label>';
 }).join('')+'</div><div class="apart wrap tiny"><span>'+(used>=campLimit?'Uncheck one to swap.':campLimit-used+' free')+'</span>'+button('campDefault','Restore five')+'</div>'+'</div>';
}
function sourceOption(option){
 const {name,reason,id,camp,active,bonus,provider,placed}=option;
 const title=reason||(provider+' · '+(bonus||name));
 const text=name+(reason?' · '+reason:'');
 if(active)return '<span class="bf-source bf-on" title="'+title+'">'+name+'</span>';
 if(reason)return '<span aria-disabled="true" class="bf-source bf-off" title="'+title+'">'+(placed?'✓ ':'')+text+'</span>';
 return button(id?'grant:'+id:'place:'+camp,'+ '+name+(id?'':' · Both groups'),'bf-source bf-add','title="'+title+'"');
}
function effectEditor(plan,who,index){
 const slot=buffSlots(plan,who)[index];
 if(!slot)return '';
 const {label,active,options}=slot;
 const status=active?[active.bonus,active.provider].filter(Boolean).join(' · '):'Open';
 const hasBlessing=blessingOf(plan,who)!=='none'&&options.some(o=>o.id);
 return '<div class="bg-editor" tabindex="-1"><div class="apart wrap"><div class="row wrap"><h3><span style="color:var(--'+P[who].color+')">'+P[who].name+'</span> · '+label+'</h3>'+effect(!!active,status)+'</div>'+
  '<div class="row">'+(hasBlessing?button('grant:none','Clear blessing'):'')+
  (label.startsWith('Party ')?button('partyPick:'+who,'Move or swap'):'')+button('buffDone','Done')+'</div></div>'+
  '<div class="bf-sources">'+options.slice().sort((a,b)=>Number(b.active)-Number(a.active)).map(sourceOption).join('')+
  (options.some(o=>o.camp!=null)?button('partyCamp','Edit campfire'):'')+'</div></div>';
}
export function coverageGrid(plan,who,filter,index){
 const stats=priestMana(plan);
 const tabs=[['all','All slots'],['active','Active'],['open','Open']]
  .map(([key,name])=>button('buffFilter:'+key,name,'','aria-pressed="'+(filter===key)+'"')).join('');
 return '<section class="bf-coverage" tabindex="-1" aria-label="Raid buff grid">'+
  '<div class="apart wrap"><div class="row wrap"><h2>Buff grid</h2>'+button('partyTop','↑ Groups')+button('partyCamp','Campfire ↓')+'</div>'+
  '<div class="gp-filters" role="group" aria-label="Filter rows by coverage">'+tabs+'</div></div>'+
  '<p class="tiny">Choose a blessing in the first row. Select any effect to see its sources and alternatives. Filters show rows with at least one match.</p>'+
  '<div class="bg-work">'+buffGrid(plan,who,filter,index)+effectEditor(plan,who,index)+'</div>'+
  '<div class="apart wrap tiny"><span>Ronnie · '+stats.pool.toLocaleString('en-US')+' mana · '+stats.mp5+' per 5s · '+(stats.fixed?'Fixed':'Estimated')+'</span>'+button('view:healing','Plan healing →')+'</div>'+
  otherSources(plan,who)+'</section>';
}
export function supportView(plan,who,tools,{last,filter='all',index=-1}={}){
 return '<section class="panel solo compare bf-page" tabindex="-1"><div class="apart"><div class="row wrap"><h2>Groups &amp; buffs</h2>'+button('partyGrid','Buff grid ↓')+button('consumes','Consumables →')+'</div>'+tools.close()+'</div>'+
  partyBoard(plan,who,tools,last)+coverageGrid(plan,who,filter,index)+campPanel(plan)+
  '<div class="apart">'+button('partyTop','↑ Groups')+button('partyGrid','↑ Buff grid')+'</div>'+
  '<div class="tiny bf-help">Direct Intellect is separate from the Lute’s all-stat bonus and the percentage from Fish Bowl or Kings. Assignments assume individual blessings when players of one class differ. Light and Salvation are recorded, with no extra healing or threat modeled. Ronnie’s adjustable mana estimate uses Tabbi’s measured buff changes. '+
  '<a href="https://news.blizzard.com/en-us/article/24301516/gather-around-the-campfire-in-world-of-warcraft-forever" target="_blank" rel="noreferrer">Campfire guide ↗</a></div></section>';
}
