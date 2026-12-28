import {baseStats} from './ronnie.js?v=27';
import {defaultBlessings} from './studio-buffs.js';
import {consumableStats} from './studio-consumes.js?v=32';
import {healerEffects} from './healer-model.js?v=21';

// Anchor the Holy priest log medians to the default Studio raid. Estimate
// buff deltas using Tabbi's Intellect and gear deltas using the sample set.
export function priestMana(draft={}){
 const {pool=baseStats.pool,mp5=baseStats.mp5,fixedMana}=draft.ronnie??{};
 const fixed=fixedMana??(pool!==baseStats.pool||mp5!==baseStats.mp5);
 if(fixed)return {pool,mp5,fixed:true,poolDelta:0,mp5Delta:0};

 const [lute=true,,candle=true,bowl=true,well=true]=draft.camp??[];
 const blessing=(draft.blessings??defaultBlessings)[6];
 // The reference kit has no extra Intellect, 2,000 flat mana from Distilled
 // Wisdom and 30 MP5 from Greater Mageblood and Lesser Mana Oil combined.
 const {3:extraInt=0,30:flatMana=0,31:extraMp5=0}=consumableStats(draft,6);
 // Tabbi has 200 Intellect from base stats and gear, plus 4% from talents.
 // Kings replaces Fish Bowl. Round down once after applying all multipliers.
 const percent=blessing==='kings'?1.10:bowl?1.08:1;
 const fx=healerEffects(draft.ronnie?.armory,draft.talents?.[6]);
 const intellect=Math.floor((200+(lute?13:0)+(candle?25:0)+extraInt+fx.int)*fx.intellect*percent);
 const poolDelta=(intellect-267)*15+(flatMana-2000)+fx.mana;

 // Wisdom replaces Mana Well. Ruth's Mana Spring stacks in the same party.
 // The default raid has Wisdom (+36) and Mana Spring (+25).
 const spring=!draft.groups||draft.groups[4]===draft.groups[6];
 const mp5Delta=(blessing==='wisdom'?36:well?29:0)+(spring?25:0)-61+(extraMp5-30)+fx.mp5;
 return {pool:baseStats.pool+poolDelta,mp5:baseStats.mp5+mp5Delta,fixed:false,poolDelta,mp5Delta};
}
