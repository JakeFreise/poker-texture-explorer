import {priestMana} from './priest-buffs.js?v=32';
import {emptyPicks,items,loadout,packOnly,slotFor} from './studio-consumes.js?v=32';
import {priceFor} from './studio-prices.js?v=24';

// Intellect, flat mana and MP5 are the only consumable inputs to priestMana.
// Skip unrelated slots before constructing any loadouts for the raid grid.
const relevant=new Set([...items.values()].filter(c=>!packOnly(c)&&
 [3,30,31].some(k=>c.stats[k]>0)).map(c=>c.id));

// Ronnie has no DPS profile. Estimate potential supply over the same 240s
// reference, before mana caps, spell spending or any timed potion returns.
export function manaPicks(draft,g){
 const slot=slotFor(g?.key);
 if(!slot||slot.key==='potions')return [];
 const ids=slot.ids.filter(id=>relevant.has(id));
 if(!ids.length)return [];
 const picks=(draft.consumables??emptyPicks()).slice();
 const original=picks[6],variant={...draft,consumables:picks};
 function estimate(id){
  picks[6]={...original,[slot.key]:id};
  return priestMana(variant);
 }
 const base=estimate(0);
 if(base.fixed)return [];
 const set=loadout(draft,6),rows=[];
 for(const id of ids){
  if(set.options(slot.key,id).blocked)continue;
  const {pool,mp5}=estimate(id);
  const mana=pool-base.pool+48*(mp5-base.mp5);
  if(mana<=0)continue;
  const {gold}=priceFor(id);
  rows.push({id,mana,perGold:gold>0?mana/gold:null});
 }
 return rows.sort((a,b)=>b.mana-a.mana||(b.perGold??0)-(a.perGold??0)||a.id-b.id);
}
