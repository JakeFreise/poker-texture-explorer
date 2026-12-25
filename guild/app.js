import {players,tiers,marketNames,marketIds,icons,fallback} from './plan.js';
import {quote} from './engine.js';
import {startPrices,readSaved,save,source,HOUR} from './market.js';
import {ico,discord,jewel} from './icons.js';

const $=id=>document.getElementById(id);
const root=new URL('./',import.meta.url);
const qs=new URLSearchParams(location.search);
const slug=i=>players[i]?.name.toLowerCase()||'raid';
const who=i=>players[i]?.name||'Full raid';
const all=players.map((_,i)=>i);
const colors=['#efc181','#efc181','#efc181','#f68ebc','#68b5ff','#c1a6ff','#ffeaad'];
const roleIcons=['shield','swords','swords','hammer','bolt','moon','star'];
const getPlayer=s=>players.findIndex(p=>p.name.toLowerCase()===s);
const limit=(s,min,max,def)=>s!==null && /^\d+$/.test(s) && +s>=min && +s<=max? +s:def;
const cache=(key)=>{const val=readSaved('guild.'+key,{});return val && typeof val==='object'&&!Array.isArray(val)?val:{}};
const overrides=cache('overrides'), checks=cache('checked');
for(const id of Object.keys(overrides)) if(!marketIds.includes(+id)||!Number.isSafeInteger(overrides[id])||overrides[id]<0) delete overrides[id];
let player=getPlayer(qs.get('player')||document.body.dataset.player),tier=limit(qs.get('tier'),0,2,1);
let bosses=limit(qs.get('bosses'),1,20,5),optional=qs.get('opt')!=='0',dark=qs.get('dark')==='1';
let matrix=qs.get('view')==='matrix',mode=qs.get('view')==='pack'?'pack':'buy';
if(matrix)player=-1;
let text='',hide=false,feed=fallback,phase='checking',costs,kit,progress,items;
const gold=n=>n==null?'—':n.toFixed(2)+'g';
const cash=n=>n==null?'—':(n<0?'−':n>0?'+':'')+gold(Math.abs(n));
const unit=n=>n===null?'Unlisted':n<1 && n>0?(n*100).toFixed(2)+'s':gold(n);
const exact=n=>n===null?'No listing':Math.floor(n/10000)+'g '+Math.floor(n%10000/100)+'s '+n%100+'c';
const time=()=>new Date(feed.t).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York',timeZoneName:'short'});
const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const manual=id=>Object.hasOwn(overrides,id);
const shortfall=r=>!!feed.listed && feed.listed[r.id]<r.q && !r.farm && r.unit!==null && !manual(r.id);
const mark=(id,s)=>'<i class="emblem" style="--hue:'+(colors[id]||'#f5c87c')+'">'+ico(s||roleIcons[id],20)+'</i>';
const statusKey='guild.checked';
const lineKey=r=>[player,mode,r.id,r.byPlayer.join('-')].join('.');
const done=r=>!!checks[lineKey(r)];
const params=()=>new URLSearchParams({tier,bosses,opt:+optional,dark:+dark,view:matrix?'matrix':mode});
const urlFor=i=>new URL((i<0?'':slug(i)+'/')+'?'+params(),root).href;
const gTotal=(q,kind)=>gold(q[kind])+(q.missing.length?'*':'');
const cfg=()=>({player,tier,prices:feed.prices,bosses,optional,dark,overrides});
function nav(){
  $('shopNav').innerHTML=ico('bag')+'Shopping list';
  $('matrixNav').innerHTML=ico('grid')+'Raid matrix';
  $('clock').innerHTML=ico('clock')+'Raid clock';
  $('shopNav').setAttribute('aria-pressed',!matrix);
  $('matrixNav').setAttribute('aria-pressed',matrix);
  $('clock').href=new URL('clock.html?player='+slug(player)+'&'+params(),root);
  $('share').innerHTML=discord+'<span>Share<span class="wide"> to Discord</span></span>';
  $('stats').innerHTML='<span>'+ico('people')+'7 players</span><span>'+ico('clock')+'4:00 target</span><span>'+ico('realm')+'US PvP · Horde</span>';
}
function roster(){
 $('roster').innerHTML='<div class="asideCard"><div class="label asideLabel">Raid roster<span>7</span></div><div id="members">'+[-1,...all].map(i=>{
  const p=players[i];
  return '<button data-player="'+i+'" aria-pressed="'+(player===i)+'">'+mark(i,i<0?'people':null)+'<span><b>'+who(i)+'</b><small>'+(p?p.role.replace(' / DPS','').replace(' / Off-tank',' · OT'):'All 7 players')+'</small></span>'+(p?'<small class="group">G'+p.party+'</small>':'')+'</button>';
 }).join('')+'</div></div><section class="guide">'+(player<0?'<b>Pull reminder</b><p>Jaketroll opens alone. DPS wait for the threat call before using oil and Flurry.</p>':'<b>'+who(player)+' · Group '+players[player].party+'</b><p>'+safe(players[player].job)+'</p>')+'<a href="'+$('clock').href+'">'+ico('clock',16)+'Open raid clock</a></section>';
}
function status(){
 const stale=Date.now()-feed.t>2*HOUR;
 const label=phase==='checking'?'Checking prices':phase==='offline'?(feed.checked?'Offline · saved prices':'Offline · sample prices'):stale?'Older prices':'Auction House';
 $('source').innerHTML='<button data-action="market" class="feed '+(phase==='checking'||phase==='offline'||stale?'old':'')+'"><span class="dot"></span><span>'+label+'</span><span class="stamp">'+time()+'</span>'+ico('info',15)+'</button>';
}
function brackets(){
 $('brackets').innerHTML=costs.map((q,i)=>{
  const active=i===tier,change=i?(q.deltaPerBoss===null?'Partial quote':cash(q.deltaPerBoss)+'<span class="deltaSuffix"> / boss</span>'):'Base cost';
  const dps=q.deltaDps>.05?'<span class="gain">+'+Math.round(q.deltaDps)+' DPS est.</span>':'';
  return '<button class="tier t'+i+'" data-tier="'+i+'" aria-pressed="'+active+'"><div class="tierHead">'+jewel(i)+'<b>'+tiers[i]+'</b><i class="radio">'+(active?ico('tick',14):'')+'</i></div><div class="tierValue">'+gTotal(q,'upfront')+' <small>upfront</small></div><div class="each">'+gTotal(q,'perBoss')+' <small>/ boss</small></div><div class="delta">'+change+dps+'</div></button>';
 }).join('');
}
function choices(){
 $('choices').innerHTML='<div class="stepper">'+ico('flask',17)+'<span>Bosses per flask</span><button data-step="-1" aria-label="One fewer boss" '+(bosses===1?'disabled':'')+'>'+ico('minus',16)+'</button><b>'+bosses+'</b><button data-step="1" aria-label="One more boss" '+(bosses===20?'disabled':'')+'>'+ico('plus',16)+'</button></div><button data-action="options" class="quiet">'+ico('gear',18)+'Options'+(!optional||dark||Object.keys(overrides).length?' •':'')+'</button>';
 let lines=[];
 if(!kit.missing.length && costs.some(c=>c.missing.length)) lines.push('* A bracket with unpriced items shows a partial total.');
 if(kit.missing.length) lines.push('* Known subtotal. '+kit.missing.length+' unpriced '+(kit.missing.length===1?'item':'items')+'. Select the item to enter a price.');
 if(kit.buy.some(shortfall)) lines.push('Some quantities exceed auction supply. Check flagged items.');
 if(kit.buy.some(r=>manual(r.id))) lines.push('Custom prices applied on this device.');
 if(dark||!optional)lines.push([dark?'Buying Dark Runes':'',!optional?'Optional extras excluded':''].filter(Boolean).join(' · '));
 $('warning').innerHTML=lines.map(x=>'<p>'+x+'</p>').join('');
}
function toolbar(){
 $('toolbar').innerHTML='<div class="switch">'+['buy','pack'].map((key,i)=>'<button data-mode="'+key+'" aria-pressed="'+(key===mode)+'">'+ico(i?'box':'cart',17)+(i?'Pack list':'Buy list')+'</button>').join('')+'</div><div class="tools"><label class="search">'+ico('search',17)+'<input id="filter" type="search" placeholder="Find item" aria-label="Find item"></label><button data-action="copy" title="Copy active list" aria-label="Copy active list">'+ico('copy',18)+'<span>Copy</span></button></div>';
 $('filter').value=text;
 $('filter').oninput=e=>{text=e.target.value;rows()};
}
function totals(){
 const checked=items.filter(done),todo=items.filter(r=>!done(r));
 const balance=todo.reduce((acc,r)=>acc+(r.upfront??0),0);
 progress=checked.length;
 $('totals').innerHTML='<div class="progress"><span class="track"><i style="width:'+progress/items.length*100+'%"></i></span>'+progress+' / '+items.length+(mode==='buy'?' collected':' packed')+'</div>'+(mode==='buy'?'<strong>'+gold(balance)+(todo.some(r=>r.missing.length)?'*':'')+' left to buy</strong>':'')+'<span class="flex"></span><label><input type="checkbox" data-hide '+(hide?'checked':'')+'>Hide done</label><button class="reset" data-action="reset" '+(!progress?'disabled':'')+' aria-label="Clear checks" title="Clear checks">'+ico('reset',16)+'</button>';
}
function icon(r) {
 const src=icons[r.id], color=['#77cdbd','#c38aed','#90b7f7','#faba7a','#78c0e7','#efa362'][r.id%6];
 return '<span class="itemArt" style="--art:'+color+'">'+ico(r.flask?'flask':r.farm?'star':/Potion|Elixir|Oil/.test(r.name)?'flask':/Bandage/.test(r.name)?'box':'bolt',19)+(src?'<img width="32" height="32" loading="lazy" referrerpolicy="no-referrer" src="'+safe(src)+'" alt="">':'')+'</span>';
}
document.addEventListener('error',e=>{if(e.target.matches?.('.itemArt img')) e.target.remove()},true);
function rows(){
 totals();
 const filtered=items.filter(r=>(!hide||!done(r)) && (r.name+' '+r.note+' '+(r.forItems||[]).map(id=>kit.pack.find(p=>p.id===id)?.name).join(' ')).toLowerCase().includes(text.toLowerCase().trim()));
 let header=matrix?players.map((p,i)=>'<th><button data-player="'+i+'">'+p.name+'</button></th>').join('')+'<th>Total</th>':'<th>Qty</th>'+(mode==='buy'?'<th>Each</th>':'<th>Lasts</th><th>CD</th>')+'<th>Upfront</th><th>Per boss</th>';
 let markup='<div class="tableScroll" tabindex="0" aria-label="Item list"><table class="'+(matrix?'matrix':mode)+'"><thead><tr><th scope="col">'+(mode==='buy'?'Item':'Consumable')+'</th>'+header+'</tr></thead><tbody>';
 for(const [i,t] of tiers.entries()){
  const group=filtered.filter(r=>r.tier===i);if(!group.length)continue;
  markup+='<tr class="divider t'+i+'"><th colspan="'+(matrix?9:mode==='buy'?5:6)+'"><span>'+t+'</span></th></tr>';
  for(const r of group){
   const ticked=done(r);
   const flag=r.farm?'Farm':r.missing.length?'Unpriced':mode==='buy'&&shortfall(r)?'Low supply':r.markets.some(manual)?'Custom':r.optional?'Optional':'';
   const quantities=matrix?r.byPlayer.map(n=>'<td class="'+(n?'':'empty')+'">'+(n||'–')+'</td>').join('')+'<td>'+r.q+'</td>':'<td>'+r.q+'</td>'+(mode==='buy'?'<td class="sub">'+(r.farm?'—':unit(r.unit))+'</td>':'<td class="sub">'+r.dur+'</td><td class="sub">'+r.cd+'</td>')+'<td class="cost">'+(r.farm?'—':gold(r.upfront))+'</td><td>'+(r.farm?'—':gold(r.perBoss))+'</td>';
   markup+='<tr class="item '+(ticked?'done':'')+'"><td><div class="name"><label><input type="checkbox" data-check="'+r.id+'" '+(ticked?'checked':'')+' aria-label="Mark '+safe(r.name)+' done"></label><button class="open" data-item="'+r.id+'">'+icon(r)+'<span>'+safe(r.name)+(flag?' <small>'+flag+'</small>':'')+(mode==='buy'&&!matrix&&!r.farm?'<span class="unitMobile">'+unit(r.unit)+' each</span>':'')+'</span></button></div></td>'+quantities+'</tr>';
  }
 }
 markup+='</tbody></table></div>';
 $('rows').innerHTML=filtered.length?markup:'<div class="emptyState">'+(hide&&items.every(done)?'Everything is checked off.':'No matching items.')+' <button data-action="all">Show all</button></div>';
}
function render(){
 costs=tiers.map((_,i)=>quote({...cfg(),tier:i}));kit=costs[tier];items=kit[mode];
 nav();roster();status();brackets();choices();toolbar();rows();
 $('title').textContent=matrix?'Raid matrix':(player===-1?'Shopping list':who(player)+'’s list');
 $('notes').innerHTML='<p>'+(matrix?'Select a player name to open their list. ':'')+(mode==='buy'?'Buy whole bottles, spare potions and turn-in materials. Select an item for exact unit prices and assignments.':'Pack the finished items after turn-ins. Weapon oils count in charges.')+'</p><p>Flasks last two hours through death. Prices use the lowest listed ask. Large orders can cost more.</p><button data-action="market">'+ico('info',16)+'How pricing works</button>';
 document.title=(matrix?'Raid matrix':who(player))+' · Chillhowl · blob.ink';
}
function update(reset=false){
 if(reset) {text='';hide=false}
 render();
 history.replaceState(null,'',urlFor(player));
}
function close(){ $('dialog').close() }
function show(title,body) {
 const d=$('dialog');d.innerHTML='<div class="dialogTop"><h2 id="dialogTitle">'+safe(title)+'</h2><button data-action="close" aria-label="Close">'+ico('close',22)+'</button></div>'+body;
 if(!d.open)d.showModal();
}
let toastTimer;
function toast(message){$('toast').textContent=message;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),2700)}
async function copy(str) {
 try{await navigator.clipboard.writeText(str); if($('dialog').open) close();toast('Copied to clipboard');}
 catch{show('Copy text','<p>Select the text and copy it to your clipboard.</p><textarea rows="8" readonly id="copyText"></textarea>');$('copyText').value=str;$('copyText').select()}
}
function priceInfo() {
 const sourceLabel=phase==='checking'?'Checking the auction house…':phase==='offline'?(feed.checked?'The feed is unavailable. Using your last saved prices.':'The feed is unavailable. Using the bundled example snapshot.'):Date.now()-feed.t>2*HOUR?'The latest snapshot is more than two hours old.':'Prices update hourly while the page is open.';
 show('Auction House','<p class="accent">US PvP · Horde · '+time()+'</p><p>'+sourceLabel+'</p><p>Found '+marketIds.filter(id=>feed.prices[id]).length+' of '+marketIds.length+' market items across all brackets. Each estimate uses the lowest unit ask. Select any item for supply and price details.</p><h3>Upfront</h3><p>Starting with empty bags, each raider buys whole flasks, oil bottles, full turn-in batches and backup potions. Farmed items cost no gold.</p><h3>Per boss</h3><p>Count charges used and spread each flask over '+bosses+' boss'+(bosses===1?'':'es')+'. Exclude the spare frost potions for Ronnie and the three warriors. Each upgrade includes earlier brackets and credits replaced items. Sweat Lord swaps Firewater for Juju Might.</p><h3>Damage estimates</h3><p>Approximate gain over the previous bracket for a four-minute fight. The model assumes 75% melee contact and 90% Shadow uptime. It gives no DPS credit for healing or survival.</p><a class="link" target="_blank" rel="noopener" href="'+source+'">View AuctionHouse.tk.gg</a>');
}
function options(){
 show('Shopping options','<form id="opts"><label class="option"><input type="checkbox" id="opt" '+(optional?'checked':'')+'><span>Include optional items<small>Conditional extras in Sweat Lord, including Crystal Charges and Juju Escape.</small></span></label><label class="option"><input type="checkbox" id="dark" '+(dark?'checked':'')+'><span>Buy Dark Runes<small>Otherwise, mana users farm Demonic Runes.</small></span></label><p>Set a unit price by selecting an item in the buy list. Custom prices stay in this browser.</p>'+(Object.keys(overrides).length?'<button type="button" class="quiet" data-action="clear">Clear custom prices ('+Object.keys(overrides).length+')</button>':'')+'<button class="primary">Apply options</button></form>');
 $('opts').onsubmit=e=>{e.preventDefault();optional=$('opt').checked;dark=$('dark').checked;close();update()};
}
function detail(id) {
 const r=items.find(x=>x.id===id);if(!r)return;
 let html='<p>'+safe(r.note)+'</p><div class="allocations">'+r.byPlayer.map((q,i)=>q?'<button data-player="'+i+'">'+who(i)+' <b>×'+q+'</b></button>':'').join('')+'</div>';
 html+='<div class="pair"><span>Upfront <b>'+gold(r.upfront)+'</b></span><span>Per boss <b>'+gold(r.perBoss)+'</b></span></div>';
 if(mode==='buy' && r.forItems.some(n=>n!==r.id))html+='<h3>Turn in for</h3><p>'+r.forItems.map(id=>{let p=kit.pack.find(x=>x.id===id);return p.q+' × '+safe(p.name)}).join(', ')+'</p>';
 if(mode==='pack')html+='<p>Duration '+r.dur+' &nbsp; · &nbsp; Cooldown '+r.cd+'</p>';
 for(const m of r.markets){
  const a=feed.prices[m]??null,d=feed.depth?.[m],s=feed.listed?.[m];
  html+='<h3><a class="link" target="_blank" rel="noopener" href="'+source+'/'+m+'">'+safe(marketNames[m])+'</a></h3><p>'+exact(a)+' each'+(s!=null?' · '+s+' listed':'')+(d!=null?' · '+d+' within 5%':'')+'</p>';
  if(mode==='pack')html+='<p>Buy '+kit.buy.find(x=>x.id===m).q+' total for this list.</p>';
 }
 if(!r.farm && mode==='buy') html+='<form id="edit"><label>Custom price per unit in gold<input id="price" type="number" required step="0.0001" min="0" max="1000000" placeholder="e.g. 41.2488" value="'+(manual(id)?overrides[id]/10000:'')+'"></label><p>Use 0 for guild supply. Only you see custom prices.</p><div class="buttons"><button class="primary">Set price</button>'+(manual(id)?'<button type="button" data-remove="'+id+'">Use market</button>':'')+'</div></form>';
 show(r.q+' × '+r.name,html);
 if($('edit'))$('edit').onsubmit=e=>{e.preventDefault();overrides[id]=Math.round($('price').valueAsNumber*10000);save('guild.overrides',overrides);close();update()};
}
function shareText(list=false) {
 const changes=kit.buy.some(r=>manual(r.id));
 const title='**Chillhowl · '+who(player)+' · '+tiers[tier]+'**';
 const stamp=(!feed.checked?'Example · ':phase==='offline'||Date.now()-feed.t>2*HOUR?'Saved snapshot · ':'')+'US PvP Horde · '+time()+(changes?' · Custom prices':'');
 const lines=[title,gTotal(kit,'upfront')+' upfront · '+gTotal(kit,'perBoss')+' per boss · '+bosses+' boss'+(bosses===1?'':'es')+'/flask',stamp];
 if(kit.missing.length)lines.push('* Partial quote, '+kit.missing.length+' unpriced.');
 if(list){
  lines.push('**'+(mode==='buy'?'Buy list':'Pack list')+'**');
  lines.push(...items.map(r=>r.q+'× '+r.name+(r.farm?' (farm)':'')));
 }
 lines.push(urlFor(player));
 return lines.join('\n');
}
function share(){
 show('Share to Discord','<p>Share a link to this exact list. Prices refresh on the page. The quote below keeps its timestamp.</p><textarea id="message" rows="6" readonly></textarea><div class="buttons"><button class="primary" data-action="discord">'+discord+'Copy message</button><button data-action="url">'+ico('link',17)+'Copy link</button></div><button class="quiet allLinks" data-action="rosterLinks">'+ico('people')+'Copy all 7 player links</button><p>Checks and personal price overrides stay on your device.</p>');
 $('message').value=shareText();
}
const actions={
 list(){matrix=false;mode='buy';update(true)},
 matrix(){player=-1;matrix=true;update(true)},
 market:priceInfo, options, close, share,
 discord:()=>copy(shareText()),url:()=>copy(urlFor(player)),copy:()=>copy(shareText(true)),
 rosterLinks:()=>copy('**Chillhowl · '+tiers[tier]+' · Shopping lists**\n'+players.map((p,i)=>p.name+' · '+urlFor(i).replace('view=matrix','view=buy')).join('\n')),
 clear(){for(const id in overrides) delete overrides[id];save('guild.overrides',{});update();options()},
 reset(){items.forEach(r=>delete checks[lineKey(r)]);save(statusKey,checks);rows()},
 all(){text='';hide=false;toolbar();rows()}
};
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.action)actions[d.action]();
 if(d.player!=null){if($('dialog').open)close();player=+d.player;matrix=false;update(true)}
 if(d.tier!=null){tier=+d.tier;update(true)}
 if(d.mode){mode=d.mode;update(true)}
 if(d.step){bosses=Math.max(1,Math.min(20,bosses+(+d.step)));update()}
 if(d.item)detail(+d.item);
 if(d.remove){delete overrides[d.remove];save('guild.overrides',overrides);close();update()}
});
document.addEventListener('change',e=>{
 const b=e.target;
 if(b.dataset.check){
  const r=items.find(r=>r.id===+b.dataset.check);if(!r)return;
  if(b.checked)checks[lineKey(r)]=true;else delete checks[lineKey(r)];
  if(!save(statusKey,checks))toast('Checks will last until you close this page');
  if(hide)rows();else{b.closest('tr').classList.toggle('done',b.checked);totals()}
 }
 if(b.hasAttribute('data-hide')){hide=b.checked;rows()}
});
$('dialog').addEventListener('click',e=>{if(e.target!==$('dialog'))return;const box=e.target.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)close()});
startPrices((data,state)=>{
 const focus=$('filter')===document.activeElement;
 feed=data;phase=state;render();if(focus)$('filter').focus();
});
setInterval(status,60000);
