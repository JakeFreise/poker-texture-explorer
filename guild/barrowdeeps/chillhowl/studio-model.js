import {combatForecast} from './combat-clock.js?v=35';
import {tankers,starterTank,defaultRotation,cleanCombat} from './combat-plan.js?v=28';
import {applyUseTimes} from './studio-use-times.js?v=15';
import {applySequence,scheduleSequence,legacy} from './studio-potions.js?v=32';
import {buildInput} from './studio-events.js?v=32';
import {cleanPicks,applyPicks,timedOverrides} from './studio-consumes.js?v=32';
import {seven, checkPlan, guildModel} from './guild-plan.js?v=19';
import {setupSeven} from './squalls.js?v=19';
import {newFit, setSim, forecast, sum} from './calibrate.js?v=19';
import {defaultRaid, raidWindows} from './raid-cues.js?v=19';
import {baseGear, iterations, jobFor} from './sim-input.js?v=21';
import {cleanTalents} from './talents.js?v=21';
import {maxTime} from './projection.js?v=19';
import {blank} from './sync.js?v=pull5';
import {qtyIds} from './encounter.js?v=3';
import {tierPack} from './studio-tiers.js?v=22';
import {jobsFor} from './auto-sim.js?v=21';
import {cleanCamp,features} from './studio-coverage.js?v=21';
import {cleanBlessings,withBlessing} from './studio-buffs.js';

// The published clock-model.js "standard" snapshot, 100 iterations per attacker.
// These are stationary sim means, never a substitute for an edited gear run.
const storedDps = [465.19888781440056, 723.187114459315, 542.5348433004975,
  580.2282132122607, 704.1539012475143, 621.0644196274226];
const template = setupSeven(seven(), newFit());
const goal = 30;


// Studio owns the camp and individual blessing controls. Keep the other
// planner views on their original settings.
export function studioJobs(plan,only=null) {
  const one=only==null?null:jobFor(plan,only);
  const jobs = only==null?jobsFor(plan):one?[{...one,i:only}]:[];
  if (plan.camp || plan.blessings || plan.consumables || plan.combat) for (const job of jobs) {
    if (plan.camp) features.forEach(({field}, i) => {
      // Do not add absent false proto fields to the historical job key.
      if (plan.camp[i] || Object.hasOwn(job.s.raidBuffs,field)) job.s.raidBuffs[field] = !!plan.camp[i];
    });
    if (plan.blessings) job.s.buffs = withBlessing(job.s.buffs, plan.blessings[job.slot]);
    applyPicks(job, plan);
    applyUseTimes(job,plan);
    const sequence=plan.consumables?.[job.slot]?.sequence;
    if(sequence)applySequence(job,plan,sequence);
    if(plan.combat){
      const pick=plan.combat.builds[job.slot].dps;
      job.combat={role:'dps',...pick};
    }
    // The queue keys the request before jobsFor adds the UI roster index.
    const {key, i, ...request} = job;
    job.key = JSON.stringify(request);
  }
  return jobs;
}

// Tank and reference jobs use the same buffs, potions and encounter seed.
// Rebuild support with the chosen gear, including weapon-specific imbues.
export function tankJobs(plan){
 if(!plan.combat)return [];
 const pairs=tankers.map(i=>{
  const build=plan.combat.builds[i];
  const create=(gear,pick,baseline=false)=>{
   const members=plan.members.map((m,j)=>i===j?{...m,build:{...m.build,gear}}:m);
   const [job]=studioJobs({...plan,members},i);
   const {key,i:index,...req}=job;
   // Keep mitigation relative to the original tank. An edited talent must
   // change the measured build without moving the shared denominator.
   if(baseline)delete req.talentsString;
   req.combat={role:'tank',...pick};
   return {...req,i:index,key:JSON.stringify(req)};
  };
  const tank=create(build.gear,build.tank);
  const reference=i===0?create(starterTank(i),defaultRotation(i,'tank'),true):null;
  return {i,tank,reference};
 });
 // A shared reference preserves the difference in mitigation between
 // players. A per-player denominator would cancel it on every default kit.
 return pairs.map(p=>({...p,reference:pairs[0].reference}));
}

// Keep illegal edits visible to the editor, but never submit overlapping doses or
// a potion the character does not have. The original draft is left untouched.
function potionSchedule(rows, packs, notes, picks) {
  return rows.map((list, i) => {
    // The shared historical clock understands four potion IDs. The Studio
    // event lanes and WoWSims use the full, independently validated schedule.
    if(picks?.[i].sequence){
      const scheduled=scheduleSequence(picks[i].sequence);
      if(scheduled.some(e=>e.reason))notes.add('Potions on cooldown were excluded. Allow 120s between doses.');
      return scheduled.filter(e=>!e.reason&&legacy.includes(e.id)).map(({at,id})=>({at,id}));
    }
    // Beast Slaying is a pre-pull item outside the old five-quantity script.
    const {id,quantities}=packs[i];
    const available = new Map([...qtyIds,250955].map(item=>[item,quantities[item]??0]));
    const time = dose => dose.at === 'burn' ? Infinity : dose.at;
    let ready = -Infinity;
    return [...list].sort((a,b) => time(a) - time(b)).filter(dose => {
      // A tier can intentionally turn off a saved cast. Keep its original
      // event ID and time for switching back, without a timing warning.
      if (!quantities[dose.id]&&(id==='unconsumed'||id==='defensive')) return false;
      if (time(dose) < ready) {
        notes.add('Potions on cooldown were excluded. Allow 120s between doses.');
        return false;
      }
      if (!available.get(dose.id)) {
        notes.add('Doses missing from the selected kit were excluded.');
        return false;
      }
      available.set(dose.id, available.get(dose.id) - 1);
      ready = time(dose) + 120;
      return true;
    });
  });
}

// A v18 return can carry one tank assignment. Reserve Smash 2 for Theythem
// and allow a separate pickup from Smash 3 with an uninterrupted threat check.
function legalPickups(raid) {
  const windows = raidWindows(raid), choices = [];
  for (let j = 2; j < windows.length; j++) {
    const start = windows[j].end;
    const stop = (windows[j + 1]?.at ?? maxTime) - raid.secure;
    for (let t = start; t < stop; t++) choices.push(t);
  }
  return choices;
}

function assignPickup(raid, t) {
  const windows = raidWindows(raid);
  const at = windows.findLastIndex(w => w.end <= t);
  const phases = windows.slice(0, Math.max(4, at + 1)).map((w, i) => ({
    ...w, tank: i === 0 ? 0 : i < at ? 1 : 3, lag: i === at ? t - w.end : 0
  }));
  return {...raid, auto20:false, phases};
}

export function studioPlan(draft) {
  const {mode = 'hp', samples = 100, secure = 3} = draft;
  const camp=cleanCamp(draft.camp);
  const picks=draft.consumables===undefined?null:cleanPicks(draft.consumables);
  if (!['hp','third','last'].includes(mode) || !iterations.includes(samples)
    || !Number.isInteger(secure) || secure < 0 || secure > 60)
    throw Error('Check the pickup strategy, threat check and number of simulations.');
  const p = structuredClone(template);
  const notes = new Set();
  p.samples = samples;
  p.shopping = blank();
  const customDoses=picks?.some(row=>row.potions)?buildInput(draft).potions:null;
  const packs=p.members.map((_,i)=>{
    const pack=tierPack(i,draft.kit[i]);
    if(!picks?.[i].potions)return pack;
    if(pack.id!=='unconsumed')throw Error('Individual potion selections require Unconsumed.');
    // Never mutate the shared preset. Slot flags control the worker's
    // inventory while the dose schedule controls which casts can fire.
    const {quantities:limits}=tierPack(i,'cheap');
    const slots={...pack.slots},quantities={};
    for(const dose of customDoses[i]){
      if(!limits[dose.id])continue;
      quantities[dose.id]=Math.min(limits[dose.id],(quantities[dose.id]??0)+1);
      delete slots[dose.id];
    }
    return {...pack,slots,quantities};
  });
  p.members.forEach((m, i) => {
    m.group = draft.groups[i];
    const {base:tier,slots,quantities}=packs[i];
    if (![1,2].includes(m.group))
      throw Error('Choose a party and kit for each player.');
    p.shopping[i].tier = tier;
    if(i>=3)p.shopping[i].recovery=1; // Use the priced Dark Rune in Studio.
    p.shopping[i].slots = {...slots};
    p.script.kits[i] = qtyIds.map(id=>quantities[id]??0);
    timedOverrides(picks?.[i],i,p.shopping[i],p.script.kits[i]);
    m.build = {tier, kitVersion:0, version:0, gear:draft.gear?.[i] ?? baseGear(i)};
  });
  if ([1,2].some(group => p.members.filter(m => m.group === group).length > 5))
    throw Error('A party can have at most five members.');
  p.raid = defaultRaid(p);
  p.raid.secure = secure;
  const rows=draft.potions??p.raid.potions;
  p.raid.potions = potionSchedule(rows.map((list,i)=>picks?.[i].potions?customDoses[i]:list), packs, notes, picks);
  if (mode === 'third') p.raid = assignPickup(p.raid, p.raid.phases[2].end);
  if (mode === 'last') {
    // Only for WoWSims' fixed 240s reference. Resolve again using the actual
    // damage curve below without feeding the result back into WoWSims.
    const reference = legalPickups(p.raid).findLast(t => t <= 240 - goal - secure);
    if (reference == null) throw Error('Shorten the threat check to fit a melee window.');
    p.raid = assignPickup(p.raid, reference);
  }
  const plan = {...checkPlan(p), mode, kit:packs.map(pack=>pack.id), camp:camp.slice(), note:[...notes].join(' ')};
  if(draft.talents!==undefined)plan.talents=cleanTalents(draft.talents);
  if(draft.combat){
    plan.combat=cleanCombat(draft.combat);
    if(['custom','finish'].includes(plan.combat.rule)){
      plan.raid.auto20=false;
      // Anchor the reference job to its own 240s fight. The mapped kill
      // is resolved independently from the returned role benchmarks.
      plan.raid.taunts=plan.combat.rule==='finish'?
        [{i:3,at:Math.max(1,240-plan.combat.finishSeconds)}]:plan.combat.taunts;
      plan.raid.phases=plan.raid.phases.map(w=>({...w,tank:plan.raid.taunts.findLast(r=>r.at<=w.end)?.i??0,lag:0}));
    }
  }
  if (picks) plan.consumables=picks;
  if (draft.blessings !== undefined) plan.blessings = cleanBlessings(draft.blessings);
  return plan;
}

function lastPickup(p, notes) {
  // Advancing the handoff changes both tanks' output and the Execute gate.
  // Search whole eligible seconds and reforecast every candidate using those
  // assignments. Comparing against the fractional kill avoids rounding up a
  // short window to a successful 30 seconds.
  const choices = legalPickups(p.raid);
  let lo = 0, hi = choices.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2), t = choices[mid];
    const trial = forecast({...p, raid:assignPickup(p.raid, t)});
    if ((trial.kill ?? maxTime) >= t + p.raid.secure + goal) lo = mid + 1;
    else hi = mid;
  }
  const t = choices[Math.max(0, lo - 1)];
  const model = guildModel({...p, raid:assignPickup(p.raid, t)});
  if (model.kill == null) {
    // Without a kill time there is no final window to aim for. Keep the
    // off-tank on the boss through the horizon instead of inventing a swap.
    const pending = assignPickup(p.raid, maxTime);
    const held = guildModel({...p, raid:pending});
    held.marks = held.marks.filter(a => a.name !== 'Seal of Fury');
    held.handoff = null;
    return held;
  }
  if (model.kill > t) {
    if (!lo) notes.add('The earliest pickup after Theythem’s turn is Smash 3. That leaves less than 30s after the threat check.');
    else if (model.kill - t - p.raid.secure >= goal + 1)
      notes.add('The pickup moves earlier to finish the threat check before Squall.');
  }
  return model;
}

export function studioForecast(plan, results = []) {
  if(plan.combat){
    // Keep paired mitigation and shield checks on the individual references.
    // The clock reads results.raidByTank separately for damage and threat.
    const perTank=key=>Object.fromEntries(tankers.map(i=>[i,results[i]?.[key]??null]));
    const combatResults=perTank('tank'),tankReference=perTank('reference');
    const forecast=combatForecast(plan,results,combatResults);
    const shields=source=>Object.fromEntries(tankers.map(i=>[i,!!source[i]?.hasShield]));
    return {...forecast,combatResults,tankReference,tankShield:shields(combatResults),dpsShield:shields(results)};
  }
  const p = checkPlan(plan);
  const snapshotSlots = [];
  const notes = new Set(plan.note ? [plan.note] : []);
  storedDps.forEach((fallback, i) => {
    const result = results?.[i];
    if (result == null) snapshotSlots.push(i);
    else if (result.error || !Number.isFinite(result.dps) || result.dps < 0)
      throw Error(result.error || 'Invalid WoWSims result for ' + p.members[i].name + '.');
    setSim(p, i, result == null ? fallback : result.dps);
  });
  setSim(p, 6, 0);
  let raw = plan.mode === 'last' ? lastPickup(p, notes) : guildModel(p);
  const third = p.raid.phases[2].end;
  if (p.raid.auto20 && raw.handoff != null && raw.handoff < third) {
    raw = guildModel({...p, raid:assignPickup(p.raid, third)});
    notes.add('The 20% threshold arrives early. The first pickup after Theythem’s turn is Smash 3.');
  }
  const kill = raw.kill == null ? null : Math.round(raw.kill);
  const rates = raw.fit.totals;
  const twenty = raw.twenty == null ? null : Math.ceil(raw.twenty);
  const occurred = t => t != null && t < (raw.kill ?? maxTime);
  const swap = occurred(raw.handoff) && !(kill == null && plan.mode === 'last') ? raw.handoff : null;
  const burn = swap != null && occurred(raw.execute) ? raw.execute : null;
  const danger = raidWindows(raw.raid).find(w => w.end === swap)?.at ?? swap;
  if (kill == null) notes.add('No projected kill within 10 minutes.');
  else if (swap == null) notes.add('The boss dies before the planned pickup.');
  else if (burn == null) notes.add('No Execute window before the projected kill.');
  return {rates, total:sum(rates), kill, swap, burn, danger, twenty,
    raw, snapshotSlots, note:[...notes].join(' ')};
}
