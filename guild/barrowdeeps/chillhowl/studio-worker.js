// One local WoWSims Forever runtime, shared across this studio's jobs.
import './wow/wasm_exec.js';
import {buildDatabase} from './db.js?v=1';
import {iterations,requestFor,runOne} from './sim-input.js?v=21';
import {raidRequest} from './raid-input.js?v=35';
import {raidEvents,raidHits} from './raid-events.js?v=35';

async function read(name){
 const url=new URL('./wow/'+name,import.meta.url);
 const response=await fetch(url,{credentials:'same-origin'});
 if(!response.ok)throw Error('Could not load the WoWSims assets ('+response.status+').');
 const raw=new Uint8Array(await response.arrayBuffer());
 if(raw[0]!==31||raw[1]!==139)return raw; // Some CDNs already unpack gzip.
 const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
 return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function boot(){
 const go=new Go();
 const [source,items]=await Promise.all([read('engine-68bc0878.gz'),read('items-052e1a55.gz')]);
 const db=JSON.parse(new TextDecoder().decode(items));
 const {instance}=await WebAssembly.instantiate(source,go.importObject);
 const ready=new Promise(resolve=>{self.wasmready=resolve});
 const exited=go.run(instance).then(()=>{throw Error('WoWSims stopped.')});
 await Promise.race([ready,exited]);
 exited.catch(()=>self.postMessage({fatal:'WoWSims stopped. Retry the simulation.'}));
 self.postMessage({items:db.items.map(({id,name,type,phase})=>[id,name,type,phase])});
 return db;
}

// The bundled icon list omits some item and weapon effects. Keep unknown
// spell IDs visible when trying alternate gear.
const effects={
 9782:'Mithril Shield Spike',11351:'Oil of Immolation',15851:'Dragonbreath Chili',
 27655:'Flame Lash',439440:'Windfury Weapon',1291099:'Adaptive Combat Assistant',
 1300240:'Cloud of Chained Essence'
};
function breakdown(db,out,player=out.raidMetrics.parties[0].players[0]){
 const rows=new Map();
 const boss=out.encounterMetrics.targets[0].unitIndex;
 for(const {id,targets} of player.actions){
  // Some items also inflict damage on their user, which is not boss DPS.
  const target=targets.find(t=>t.unitIndex===boss);
  if(!(target?.damage>0))continue;
  const {spellId=0,itemId=0,otherId,tag}=id;
  const hand=tag===14?' (MH)':tag===15?' (OH)':'';
  const key=[spellId,itemId,otherId,hand].join('/');
  if(!rows.has(key)){
   const source=spellId?db.spellIcons.find(x=>x.id===spellId)?.name||effects[spellId]||'Spell #'+spellId
     :itemId?db.itemIcons.find(x=>x.id===itemId)?.name||'Item #'+itemId
     :otherId==='OtherActionAttack'?'Melee':otherId;
   rows.set(key,{name:source+hand,spellId,itemId,damage:0,dps:0,casts:0});
  }
  const row=rows.get(key);
  row.damage+=target.damage/out.iterationsDone;
  row.dps=row.damage/out.avgIterationDuration;
  row.casts+=target.casts/out.iterationsDone;
 }
 return [...rows.values()].sort((a,b)=>b.dps-a.dps||a.name.localeCompare(b.name));
}

// One engine invocation per tank setup. The six actors share the target's
// aura state, clock and RNG. Read costs and damage from this same run.
function sharedRaid(db,job){
 const {request,slots}=raidRequest(db,job.shared,buildDatabase,{samples:job.samples});
 request.simOptions.debugFirstIteration=true;
 const out=JSON.parse(self.raidSimJson(JSON.stringify(request))||'null');
 if(out?.error)throw Error((out.error.message||'WoWSims rejected the raid.').split('\n')[0].slice(0,165));
 const duration=out?.avgIterationDuration,raid=out?.raidMetrics;
 if(!raid||out.iterationsDone!==job.samples||duration!==request.encounter.duration)
  throw Error('WoWSims did not finish the shared encounter.');
 const events=raidEvents(db,out.logs,slots,duration).concat(raidHits(db,out.logs,slots,duration)).sort((a,b)=>a.t-b.t);
 if(!events.length)throw Error('WoWSims did not return a shared combat log.');
 const labels=new Map(events.filter(e=>e.spellId).map(e=>[e.spellId,e.name]));
 const auras=unit=>(unit.auras??[]).filter(a=>a.id?.spellId&&a.uptimeSecondsAvg>0).map(a=>({
  id:a.id.spellId,name:labels.get(a.id.spellId)??db.spellIcons.find(s=>s.id===a.id.spellId)?.name??'Spell #'+a.id.spellId,
  uptime:a.uptimeSecondsAvg,procs:a.procsAvg
 })).sort((a,b)=>b.uptime-a.uptime);
 const players=[];
 for(const [group,party] of slots.entries())for(const [index,slot] of party.entries()){
  const p=raid.parties[group]?.players?.[index];
  if(!p||p.name!==request.raid.parties[group].players[index].name)
   throw Error('Unexpected player order in the shared encounter.');
  players[slot]={slot,group:group+1,dps:p.dps.avg,sd:p.dps.stdev,tps:p.threat.avg,
   actions:breakdown(db,out,p),auras:auras(p)};
 }
 return {players,duration,events,tank:job.tank,n:out.iterationsDone,dps:raid.dps.avg,
  sd:raid.dps.stdev,bossAuras:auras(out.encounterMetrics.targets[0])};
}

// Cast starts in the first stationary iteration. An APL priority identifies
// the player's action, excluding triggered damage, swing events and ticks.
function rotation(db,logs){
 const casts=[];
 const spell=/^\[(\d+\.\d+)\] \[[^\]\n]+ \(#1\)\] Casting \{SpellID: (\d+)(?:, Tag: (-?\d+))?\} .* APL: priority /gm;
 for(const [,time,id,tag] of logs.matchAll(spell)){
  // Heroic Strike logs the queue (tag 1) and the strike that consumes it.
  if(id==='11567'&&tag==='1')continue;
  const name=db.spellIcons.find(x=>x.id===+id)?.name;
  if(name)casts.push({t:+time,name});
 }
 return casts;
}

// Static health of the equipped, buffed reference build. Reading the first
// health event instead would miss players who never lose HP in the benchmark.
function staticStats({raid,encounter}){
 const log=console.log;
 try{
  // This synchronous Go export echoes the entire request, including the
  // player's name and gear. Keep it out of the worker's diagnostic output.
  console.log=(message,...args)=>{
   if(!String(message).includes('Compute stats request: '))log(message,...args);
  };
  const stats=JSON.parse(self.computeStatsJson(JSON.stringify({raid,encounter})));
  // WoWSims Forever proto/common.proto, StatArmor = 27 and StatHealth = 29.
  const values=stats.errorResult?null:stats.raidStats?.parties?.[0]?.players?.[0]?.finalStats?.stats;
  const hp=values?.[29],armor=values?.[27];
  return {maxHp:Number.isFinite(hp)&&hp>0?Math.round(hp):null,
   armor:Number.isFinite(armor)&&armor>=0?Math.round(armor):null};
 }finally{console.log=log}
}

// Count the target's main and off hand attempts against this player.
// These observed rates include the selected APL's use of Shield Block.
// Boss swings exclude self-damage, including Dark and Demonic Runes.
function meleeMetrics(out){
 const player=out.raidMetrics.parties[0].players[0],boss=out.encounterMetrics.targets[0];
 let hits=0,damage=0,blocks=0,dodges=0,parries=0,misses=0;
 for(const action of boss.actions??[]){
  if(action.id?.otherId!=='OtherActionAttack')continue;
  const t=action.targets?.find(x=>x.unitIndex===player.unitIndex);
  if(!t)continue;
  hits+=t.casts;damage+=t.damage;
  blocks+=t.blocks+t.blockedCrits+t.glanceBlocks;
  dodges+=t.dodges;parries+=t.parries;misses+=t.misses;
 }
 const pct=n=>hits?n*100/hits:0;
 return {swings:hits/out.iterationsDone,block:pct(blocks),dodge:pct(dodges),parry:pct(parries),miss:pct(misses),
  meleeDtps:damage/(out.iterationsDone*out.avgIterationDuration)};
}
function combatMetrics(db,job,out,stats){
 const p=out.raidMetrics.parties[0].players[0];
 const result={tps:p.threat?.avg,dtps:p.dtps?.avg,armor:stats.armor,
  hasShield:db.items.find(item=>item.id===job.gear[15])?.weaponType===7,...meleeMetrics(out)};
 // The encounter applies Stoneshield only during its actual buff window.
 // If the benchmark includes it, pair the same job without the potion
 // for the physical damage scale. Keep total DTPS and TPS from the real run.
 const stones=[4623,13455];
 if(job.combat?.role==='tank'&&stones.some(id=>job.s.timing[id]?.length)){
  const s=structuredClone(job.s);
  for(const id of stones)delete s.timing[id];
  s.consumes.potions=s.consumes.potions.filter(id=>!stones.includes(id));
  const req=requestFor(db,{...job,s},buildDatabase);
  const base=JSON.parse(self.raidSimJson(JSON.stringify(req)));
  if(base.error||base.iterationsDone!==job.samples)throw Error('Incomplete melee reference without Stoneshield.');
  result.meleeDtps=meleeMetrics(base).meleeDtps;
 }
 if(!stats.maxHp||!Object.values(result).every(x=>typeof x==='boolean'||Number.isFinite(x))||
    job.combat?.role==='tank'&&result.meleeDtps<=0)throw Error('Incomplete combat metrics. Check gear and rotation.');
 return result;
}

// Comparisons share the reference build and seed, but use separate random
// streams per label. Save the DPS for each iteration so the caller can pair
// the same rolls across builds. No debug log, action breakdown or stats pass.
function measure(db,job){
 const n=job.samples;
 if(!Number.isInteger(n)||n<2||n>2000)throw Error('Choose 2 to 2,000 comparison iterations.');
 // requestFor validates the normal raid presets. Short comparison batches
 // change only the simulation options, after building that same request.
 const input=requestFor(db,{...job,samples:iterations[0]},buildDatabase);
 Object.assign(input.simOptions,{iterations:n,saveAllValues:true,useLabeledRands:true});
 const text=self.raidSimJson(JSON.stringify(input));
 if(!text)throw Error('WoWSims rejected the player data.');
 const out=JSON.parse(text);
 if(out.error)throw Error((out.error.message||'WoWSims failed').split('\n')[0].slice(0,165));
 const metric=out.raidMetrics?.parties?.[0]?.players?.[0]?.dps;
 return {dps:metric?.avg,sd:metric?.stdev,n:out.iterationsDone,values:metric?.allValues};
}

const runtime=boot().catch(e=>{
 self.postMessage({fatal:'Could not start WoWSims. '+e.message});
 return null;
});
self.onmessage=async({data:{job,id,measure:comparison}})=>{
 const db=await runtime;
 if(!db)return;
 try{
  if(job.shared){
   self.postMessage({id,result:sharedRaid(db,job)});
   return;
  }
  if(comparison){
   self.postMessage({id,result:measure(db,job)});
   return;
  }
  // Reuse runOne's validation and request format. Collect breakdowns from
  // that exact run, never a second roll of the encounter.
  let raw,input;
  const result=runOne(db,job,buildDatabase,request=>{
   input=JSON.parse(request);
   input.simOptions.debugFirstIteration=true;
   raw=self.raidSimJson(JSON.stringify(input));
   return raw;
  });
  const out=JSON.parse(raw);
  result.actions=breakdown(db,out);
  result.rotation=rotation(db,out.logs??'');
  const stats=staticStats(input);
  result.maxHp=stats.maxHp;
  if(job.combat||job.combatStats)Object.assign(result,combatMetrics(db,job,out,stats));
  self.postMessage({id,result});
 }catch(e){
  self.postMessage({id,error:e.message||'Simulation failed.'});
 }
};
