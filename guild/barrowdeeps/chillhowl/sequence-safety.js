import {makeRaidScreen} from './sequence-survival.js?v=32';
import {squallScreen} from './squall-screen.js?v=32';
import {potionInfo} from './potion-info.js?v=15';

// Each candidate keeps the current encounter clock and offensive profile.
// Apply reruns the forecast. A forced entry percentage is an optional,
// separate Blizzard-only stress test, never the default source of HP.
export function createSafety(m,results,settings,local){
 const raidReplay=makeRaidScreen(m,results,settings,local);
 return (i,rows,entryPct=null)=>{
  const screens=new Map();
  function risk(doses){
   const relevant=doses.filter(({id})=>{
    const info=potionInfo(id);
    return info.frost||info.health||info.armor||i===6&&info.mana;
   });
   const key=JSON.stringify(relevant.map(x=>[x.at,x.id,x.dose]));
   if(!screens.has(key)){
    const {screen:live,...raid}=raidReplay(i,relevant);
    const screen=entryPct==null?live:squallScreen(m,i,live.maxHp,doses,{...settings,entryPct},local);
    screens.set(key,{screen,raid});
   }
   return screens.get(key);
  }
  return rows.map(({timed})=>{
   const withPots=risk(timed);
   // Keep the same recovery casts, including mana and health potions.
   const without=risk(timed.filter(r=>!potionInfo(r.id).frost));
   return {...withPots,without};
  });
 };
}
