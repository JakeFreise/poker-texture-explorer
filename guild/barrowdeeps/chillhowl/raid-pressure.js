// Optional additional boss mechanics for the four non-tank slots. Based on
// 50 player/pulls from 18 role-tagged WCL Forever kills. The 50 openers,
// 58 returns and 99 complete Squalls include 149 recorded events, with
// 43 more in unfinished melee tails excluded. A clean block stays clean.
import {pressureSample} from './raid-pressure-data.js';
import {stormSampleIndex} from './squall-screen.js?v=32';
import {potionRoll} from './ronnie.js?v=27';

// All five spell IDs deal Frost damage. Schools from WoW Forever spell
// records at wowhead.com/forever/spell=<id> and, for Snowdrift,
// foreverhead.com/spell/1305338/snowdrift. Magnitudes come only from logs.
const names={1302989:'Stalagmite Upheaval',1305105:'Stalagmite Upheaval',
 1302846:'Snowlder Toss',1304936:'Furious Smash',1305338:'Snowdrift'};

export function raidPressure(m,i,number,scale=100){
 const profile=pressureSample.profiles[i];
 if(!profile)return [];
 const kill=m.raw.kill??600,events=[],n=number-1;
 function append([duration,hits],start,stop){
  for(const [ms,id,amount] of hits){
   // Respect the planned clock even when the kill interrupts the block.
   // A logged Smash belongs exactly on the channel's final boundary.
   const t=ms===duration?stop:start+ms*(stop-start)/duration;
   if(t>=kill)break;
   events.push({t,kind:'hit',i,key:'hazard',name:names[id],amount:Math.round(amount*scale/100),frost:true});
  }
 }
 function melee(j,from,to){
  const blocks=j?profile.returns:profile.openers;
  append(blocks[potionRoll(n,'meleeHazard/'+i+'/'+j,[0,blocks.length-1])],from,to);
 }
 let start=0;
 const windows=m.tanks.windows;
 for(const [j,{at,end}] of windows.entries()){
  if(start>=kill)break;
  melee(j,start,at);
  if(at>=kill)break;
  // Preserve the Blizzard target's own additional hits during this Squall.
  append(profile.storms[stormSampleIndex(i,n,j)],at,end);
  start=end;
 }
 // The encounter planner can stop scheduling Squalls before the 600s
 // horizon. Include the final partial return at its original pace.
 const last=windows.at(-1);
 if(last&&last.end<kill&&m.raw.raid?.interval>last.end-last.at){
  melee(windows.length,last.end,last.at+m.raw.raid.interval);
 }
 return events;
}
