import {iterations,requestFor} from './sim-input.js?v=21';

// Support is resolved up front by studioJobs for each build. Reject jobs
// from different party configurations instead of granting the union.
function sharedSupport(previous,current){
 if(previous&&[...Object.keys(previous),...Object.keys(current)].some(k=>previous[k]!==current[k]))
  throw Error('Raid support changed. Rebuild the party jobs together.');
 return {...current};
}

// The six attacking builds share one target. Ronnie's modeled healing and
// mana stay in the encounter replay, not a substitute DPS priest profile.
export function raidRequest(db,jobs,buildDatabase,options={}){
 if(!Array.isArray(jobs)||jobs.length!==6||new Set(jobs.map(j=>j?.slot)).size!==6||
    Array.from(jobs).some(j=>!Number.isInteger(j?.slot)||j.slot<0||j.slot>5))
  throw Error('Choose one build for each of the six attackers.');
 const {duration=240,samples=jobs[0].samples}=options;
 if(!Number.isFinite(duration)||duration<1||duration>600)throw Error('Choose a fight length from 1 to 600 seconds.');
 if(!Number.isInteger(samples)||samples<1||samples>2000)throw Error('Choose 1 to 2,000 raid iterations.');

 const slots=[[],[]],parties=slots.map(()=>({players:[]}));
 let base,tankIndex,buffs,debuffs;
 // Stable roster order also keeps the engine's random streams comparable
 // when callers replace a DPS job with an active tank job.
 for(const job of [...jobs].sort((a,b)=>a.slot-b.slot)){
  const g=job.group-1,party=parties[g];
  if(![1,2].includes(job.group)||party.players.length>=5)throw Error('Use two parties of up to five players.');
  const input=requestFor(db,{...job,samples:iterations[0]},buildDatabase);
  const member=input.raid.parties[0];
  if(!base)base=input;
  if(input.raid.tanks.length){
   if(tankIndex!==undefined)throw Error('Choose one active tank for the shared target.');
   // UnitReference uses five positions per party, including vacant slots.
   tankIndex=5*g+party.players.length;
  }
  slots[g].push(job.slot);
  party.players.push(member.players[0]);
  // The Forever APL casts totems and Devotion Aura on the provider, but
  // teammates need the support flags. Keep Mana Spring and Devotion local.
  party.buffs=sharedSupport(party.buffs,member.buffs);
  buffs=sharedSupport(buffs,input.raid.buffs);
  // A single-player job approximates another player's Gift with a
  // permanent debuff. Here the real wearer can proc it on the target.
  const effects={...input.raid.debuffs};
  delete effects.giftOfArthas;
  debuffs=sharedSupport(debuffs,effects);
 }
 if(tankIndex===undefined)throw Error('Choose one active tank for the shared target.');

 // Let real casts supply Shout and build Sunder stacks from zero.
 delete buffs.battleShout;
 delete debuffs.sunderArmor;
 const raid={parties,buffs,debuffs,tanks:[{type:1,index:tankIndex}]};
 const encounter={...base.encounter,duration,targets:[{...base.encounter.targets[0],tankIndex:0}]};
 const simOptions={...base.simOptions,iterations:samples,useLabeledRands:true};
 return {request:{...base,raid,encounter,simOptions},slots};
}
