import {people,defaults,project} from './projection.js?v=1';
import {tiers} from './plan.js?v=pull5';
import {mixedQuote} from './mixed.js?v=pull5';
import {coverage,potionPlan} from './slots.js?v=pull5';
import {makeScript,plannedActions,snapshot} from './encounter.js?v=3';
import {cached,exchange} from './sync.js?v=pull5';
import {readSaved,save} from './market.js?v=pull5';

const endpoint='https://blob-ink-guild-sync.jakebake.chatgpt.site/api/builds';
const playerIDs=people.map(p=>p.alias.toLowerCase());
const roles={tank:'Main tank',ot:'Off-tank',melee:'Melee DPS',ranged:'Ranged DPS',healer:'Healer'};
const assignments=['tank','ot','melee','melee','melee','ranged','healer'];
const slots=['Head','Neck','Shoulders','Back','Chest','Wrists','Hands','Waist','Legs','Feet','Ring 1','Ring 2','Trinket 1','Trinket 2','Main hand','Off hand','Ranged / relic'];
const esc=s=>String(s).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const uint=v=>Number.isSafeInteger(v)&&v>=0;
const validGear=g=>Array.isArray(g)&&g.length===slots.length&&g.every(id=>uint(id)&&id<=9999999);
const localKey=i=>'chill.build.v1.'+playerIDs[i];
const clock=t=>(t<0?'−':'')+Math.floor(Math.abs(t)/60)+':'+String(Math.abs(t)%60).padStart(2,'0');
function blank(i,version){
 return {player:playerIDs[i],role:assignments[i],gear:slots.map(()=>0),sim:0,version:0,kitVersion:version};
}
// WoWSims EquipmentSpec order. Empty slots must remain in their original positions.
export function gearFromJSON(data){
 const items=data?.player?.equipment?.items??data?.equipment?.items??data?.gear?.items??data?.items??data?.gear??data;
 if(!Array.isArray(items)||items.length!==17)throw Error('Use one WoWSims gear export with 17 items, including empty slots.');
 const gear=items.map(v=>{
   if(v==null)return 0;
   if(typeof v==='object'&&!Array.isArray(v)){
     if(!Object.keys(v).length)return 0;
     return v.id;
   }
   return v;
 });
 if(!validGear(gear))throw Error('Each gear slot needs a numeric item ID from 0 to 9,999,999.');
 return gear;
}
export function gearToJSON(gear){
 if(!validGear(gear))throw Error('Check all 17 item IDs.');
 return {items:gear.map(id=>id?{id}:{})};
}
function buildFields(b){
 if(!b||!playerIDs.includes(b.player)||!Object.hasOwn(roles,b.role)||typeof b.role!=='string'||!validGear(b.gear)||
    !Number.isFinite(b.sim)||b.sim<0||b.sim>20000||!uint(b.kitVersion)||!uint(b.version))
   throw Error('Check role, gear and the WoWSims DPS value (0–20,000).');
 return {player:b.player,role:b.role,gear:b.gear.slice(),sim:b.sim,kitVersion:b.kitVersion,version:b.version};
}
export function readBuilds(data){
 if(!Array.isArray(data?.builds)||data.builds.length>7)throw Error('Unexpected build list.');
 const seen=new Set();
 return data.builds.map(entry=>{
  const b=buildFields(entry);
  if(!b.version||!uint(entry.updated)||seen.has(b.player))throw Error('Unexpected build version or duplicate player.');
  seen.add(b.player);
  return {...b,updated:entry.updated};
 });
}
async function request(body){
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),12000);
 try{
  const r=await fetch(endpoint,{credentials:'omit',cache:'no-store',signal:ctrl.signal,redirect:'error',referrerPolicy:'no-referrer',
   ...(body?{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify(buildFields(body))}:{})});
  if(!r.ok&&!(body&&r.status===409))throw Error('Build service unavailable. Refresh before trying again.');
  return {builds:readBuilds(await r.json()),conflict:r.status===409};
 }finally{clearTimeout(timeout)}
}

export async function fetchTeam(){
 const [{rows},{builds}]=await Promise.all([exchange(),request()]);
 return {builds,rows};
}
export function kitSummary(rows,i){
 const row=rows[i];
 if(row.tier==null)return null;
 const kit=mixedQuote({picks:rows.map(r=>r.tier),recovery:rows.map(r=>r.recovery),slots:rows.map(r=>r.slots),optional:rows.map(r=>!!r.extras)}).byPlayer[i];
 const c=defaults(),script=makeScript();
 script.kits=snapshot(rows);
 const timers=potionPlan(i,kit).filter(([t])=>t<0).map(([t,id])=>({t,name:kit.pack.find(x=>x.id===id).name}));
 const planned=plannedActions(c,project(c),script).filter(a=>a.i===i&&
   (a.kind==='pot'||a.k==='oilofimmolation'||a.k==='jujuflurry'));
 return {kit,coverage:coverage(i,kit),timers:[...timers,...planned]};
}

export function mountLoadout(el,{onLoad,initial=-1}={}){
 const style=document.createElement('link');
 style.rel='stylesheet';style.href=new URL('./loadout.css?v=1',import.meta.url).href;
 if(!document.querySelector('link[href="'+style.href+'"]'))document.head.append(style);
 const box=document.createElement('details');
 box.className='card playerBuild';el.append(box);
 box.innerHTML='<summary>Player builds &amp; consumables</summary>'+
  '<fieldset><div class="group buildHead"><label>Character<select data-field="who">'+people.map((p,j)=>'<option value="'+j+'">'+esc(p.alias)+'</option>').join('')+'</select></label>'+
  '<button data-act="refresh">Refresh from guild</button><button data-act="team">Load team builds</button></div>'+
  '<div data-field="identity"></div><div class="group buildHead"><label>Role<select data-field="role">'+Object.entries(roles).map(([v,name])=>'<option value="'+v+'">'+name+'</option>').join('')+'</select></label>'+
  '<label>WoWSims mean DPS<input type="number" data-field="sim" min="0" max="20000" step="any" required></label>'+
  '<button data-act="import">Import gear JSON</button><input hidden type="file" accept=".json,application/json" data-field="file"><button data-act="export">Export gear JSON</button></div>'+
  '<p>Enter item IDs or import a WoWSims gear set. Zero means empty. Only item IDs are kept, without enchants or other modifiers. Check the off hand and any swap weapons in WoWSims.</p>'+
  '<div class="buildGrid">'+slots.map((s,j)=>'<label>'+s+'<input type="number" min="0" max="9999999" step="1" inputmode="numeric" data-gear="'+j+'"></label>').join('')+'</div>'+
  '<p>Changing gear or role clears the sim. After any change to gear, buffs or role, run WoWSims with the new setup and enter its mean DPS. Zero means no DPS estimate. Item IDs alone cannot predict damage.</p>'+
  '<div data-field="kit"></div><div class="group"><button data-act="save">Save on device</button><button data-act="apply">Apply to plan</button><button data-act="revert">Use posted version</button></div>'+
  '<p>Publishing shares this player’s role, item IDs, DPS and shopping revision with everyone. Anyone can update them. Files and combat logs stay on your device.</p>'+
  '<button class="primary" data-act="post">Publish build publicly</button></fieldset>'+
  '<p data-field="notice" role="status" aria-live="polite"></p>';
 const field=k=>box.querySelector('[data-field="'+k+'"]'), button=k=>box.querySelector('[data-act="'+k+'"]');
 const ids=[...box.querySelectorAll('[data-gear]')],block=box.querySelector('fieldset');
 const info=(msg,bad=false)=>{field('notice').textContent=msg;field('notice').className=bad?'gold':'ok'};
 let rows=cached(),builds=[],online=false,i=people[initial]?initial:0,fetched=false;
 const drafts=new Map();
 const shared=()=>builds.find(b=>b.player===playerIDs[i]);
 const current=()=>drafts.get(i);
 function draft(){
  if(!drafts.has(i)){
   let local;
   try{local=buildFields(readSaved(localKey(i),null))}catch{}
   if(local?.player===playerIDs[i])drafts.set(i,local);
   else drafts.set(i,buildFields(shared()||blank(i,rows[i].version)));
  }
  return current();
 }
 function meta(){
  const b=draft(),p=people[i],remote=shared(),conflict=online&&b.version!==(remote?.version||0);
  const stamp=remote?'Posted v'+remote.version+' · '+new Date(remote.updated).toLocaleString():'No posted build';
  const stale=b.kitVersion!==rows[i].version;
  field('identity').innerHTML='<div class="group"><b>'+esc(p.name)+'</b><a href="'+esc(p.armory)+'" target="_blank" rel="noreferrer">Armory ↗</a>'+
    '<a href="'+esc(p.importLink)+'" target="_blank" rel="noreferrer">WoWSims ↗</a><span>'+esc(online?stamp:'Offline draft')+' · '+b.gear.filter(Boolean).length+'/17 slots</span></div>'+
    (conflict?'<p class="gold">A newer build exists. Export or save this draft before choosing Use posted version.</p>':'')+
    (stale?'<p class="gold">Consumables changed. Verify the new kit and re-enter the simulated DPS, or enter zero.</p>':'');
  button('post').disabled=!online||conflict||stale;
  button('apply').disabled=stale;
  button('revert').disabled=!online||!remote;
 }
 function kit(){
  const row=rows[i],q=kitSummary(rows,i);
  let body='<div class="between"><b>'+esc(tiers[row.tier]||'No bracket selected')+' · '+(online?'shopping':'cached')+' v'+row.version+'</b>'+
   '<a target="_blank" rel="noreferrer" href="./'+playerIDs[i]+'/#loadout">Edit consumable slots ↗</a></div>';
  if(q){
   const {coverage:c,kit:k,timers}=q;
   body+='<p>'+c.filled+'/'+c.total+' buff slots planned. Timings use the original four-minute plan. Check threat before Execute and mana before drinking.</p>'+
    '<ul class="buildTimes">'+timers.map(a=>'<li><b>'+clock(a.t)+'</b> '+esc(a.name)+(a.conditional?' <small>if ready</small>':'')+'</li>').join('')+'</ul>'+
    '<details><summary>Packed consumables · '+k.pack.length+' items</summary><ul class="buildPack">'+k.pack.map(r=>'<li><b>'+r.q+'×</b> '+esc(r.name)+(r.reserves?' · '+r.reserves+' spare':'')+'</li>').join('')+'</ul></details>';
  }
  field('kit').innerHTML=body+'<p>After shopping edits, refresh from guild to see the latest choices. Shopping assignments use the original seven roles.</p>';
 }
 function paint(){
  const b=draft();
  field('who').value=i;field('role').value=b.role;field('sim').value=b.sim;
  ids.forEach((el,j)=>el.value=b.gear[j]||'');
  meta();kit();
 }
 function edited(){
  const b=current();b.sim=0;b.kitVersion=rows[i].version;field('sim').value=0;
  meta();info('Gear or role changed. Run WoWSims before entering new DPS.',true);
 }
 field('role').onchange=e=>{current().role=e.target.value;edited()};
 field('sim').oninput=e=>{current().sim=e.target.valueAsNumber;current().kitVersion=rows[i].version;meta();info('DPS edited locally.')};
 ids.forEach((el,j)=>el.oninput=()=>{current().gear[j]=el.value===''&&!el.validity.badInput?0:el.valueAsNumber;edited()});
 field('who').onchange=e=>{i=+e.target.value;paint();info('Editing '+people[i].alias+' on this device.')};
 function check(){
  if(!field('sim').reportValidity()||ids.some(el=>!el.reportValidity()))throw Error('Check your gear and DPS inputs.');
  return buildFields(current());
 }
 function action(fn){
  return async()=>{
   if(block.disabled)return;
   block.disabled=true;
   try{await fn()}catch(e){info(e.name==='AbortError'?'Request timed out. Refresh before retrying.':e.message||'Please try again.',true)}
   finally{block.disabled=false}
  };
 }
 async function refresh(){
  info('Checking posted builds and consumables…');
  const res=await Promise.allSettled([exchange(),request()]);
  if(res[0].status==='fulfilled')rows=res[0].value.rows;
  if(res[1].status==='fulfilled')builds=res[1].value.builds;
  online=res.every(r=>r.status==='fulfilled');
  if(!fetched&&online)drafts.clear();
  fetched=true;paint();
  if(!online)throw Error('Could not refresh both builds and shopping. Local drafts are available. Check your connection before publishing.');
  info(builds.length+' of 7 posted. Local drafts are kept until you choose a posted version.');
 }
 async function apply(team){
  if(team)await refresh();
  else{
   rows=(await exchange()).rows;meta();kit();
   if(current().kitVersion!==rows[i].version)throw Error('The shopping list changed. Recheck your sim before applying.');
  }
  const selected=team?builds:[check()];
  const stale=selected.filter(b=>b.kitVersion!==rows[playerIDs.indexOf(b.player)].version);
  const message=await onLoad(structuredClone(selected),structuredClone(rows));
  info((typeof message==='string'?message:'Applied '+selected.length+' build(s) to the plan.')+
   (stale.length?' Re-sim needed for '+stale.map(b=>b.player).join(', ')+'.':''),!!stale.length);
 }
 button('team').onclick=action(()=>apply(true));
 button('apply').onclick=action(()=>apply(false));
 button('refresh').onclick=action(refresh);
 button('save').onclick=action(()=>{
  if(!save(localKey(i),check()))throw Error('Device storage is unavailable. Export the gear JSON to keep your item IDs.');
  info('Saved '+people[i].alias+' on this device only.');
 });
 button('revert').onclick=action(()=>{
  const b=shared();if(!b)return;
  drafts.set(i,buildFields(b));paint();info('Posted build loaded. Save on device to replace any saved local draft.');
 });
 button('post').onclick=action(async()=>{
  const b=check();
  info('Checking the shopping revision before publishing…');
  rows=(await exchange()).rows;meta();kit();
  if(b.kitVersion!==rows[i].version)throw Error('Shopping changed. Check consumables and rerun your sim before posting.');
  const reply=await request(b);builds=reply.builds;
  const posted=shared();
  if(reply.conflict||!posted||posted.version<=b.version){
   online=false;meta();throw Error('The build or shopping list changed, or the save was not confirmed. Your edits remain local. Refresh and review both before posting again.');
  }
  drafts.set(i,buildFields(posted));paint();
  info('Published '+people[i].alias+' · v'+posted.version+'.'+(save(localKey(i),current())?'':' Local storage unavailable.'));
 });
 button('import').onclick=()=>field('file').click();
 field('file').onchange=action(async()=>{
  const input=field('file'),f=input.files[0];input.value='';
  if(!f)return;
  if(f.size>4*1024*1024)throw Error('Use a single gear JSON below 4 MB.');
  let data;try{data=JSON.parse(await f.text())}catch{throw Error('Could not read that JSON file.')}
  current().gear=gearFromJSON(data);edited();paint();
 });
 button('export').onclick=action(()=>{
  const url=URL.createObjectURL(new Blob([JSON.stringify(gearToJSON(check().gear),null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=playerIDs[i]+'-gear.json';
  link.click();setTimeout(()=>URL.revokeObjectURL(url),3000);info('Exported 17 equipment slots. No player data was uploaded.');
 });
 box.ontoggle=()=>{if(box.open&&!fetched)action(refresh)()};
 paint();box.open=!!people[initial];
 return box;
}
