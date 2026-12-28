import {quote,runeNote,slotKey} from './engine.js?v=walls1';
import {players,tiers,steps} from './plan.js?v=walls1';

// Use the raid's item order even if only one player has confirmed.
const order={buy:new Map(),pack:new Map()};
const tips=new Map();
for(const row of steps.flat()){
  if(!tips.has(row.id)) tips.set(row.id,row.tip);
  const mats=row.buy.length?row.buy.map(m=>m.id):[row.id];
  if(row.id===12662) mats.push(20520,9421);
  for(const id of mats) if(!order.buy.has(id)) order.buy.set(id,order.buy.size);
  if(!order.pack.has(row.id)) order.pack.set(row.id,order.pack.size);
}
order.pack.set(20520,order.pack.get(12662)+0.1);
order.pack.set(9421,order.pack.get(12662)+0.2);
tips.delete(12662);
tips.delete(11951);
tips.set(12450,'Save one for the final handoff. With four, Jaketroll opens in melee at ~0:02 and other melee use Flurry on GO.');
tips.set(8956,'Jaketroll opens in melee at ~0:02. Other melee oil on GO. Bongclam saves oil for the pickup. Only ten-oil kits refresh at +15s.');

function merge(personal,mode){
  const rows=new Map();
  for(const q of personal){
    for(const entry of q[mode]){
      let row=rows.get(entry.id);
      if(!row){
        row={...entry,byPlayer:[...entry.byPlayer]};
        if(entry.forItems) row.forItems=[...entry.forItems];
        rows.set(row.id,row);
        continue;
      }
      row.q+=entry.q;
      row.tier=Math.min(entry.tier,row.tier);
      row.optional &&= entry.optional;
      if(mode==='pack') row.reserves+=entry.reserves;
      for(const [i,n] of entry.byPlayer.entries()) row.byPlayer[i]+=n;
      if(entry.forItems) for(const id of entry.forItems) if(!row.forItems.includes(id)) row.forItems.push(id);
      for(const key of ['upfront','perBoss']) {
        row[key]=row[key]===null || entry[key]===null ? null : row[key]+entry[key];
      }
    }
  }
  const rank=id=>order[mode].get(id)??order[mode].get(slotKey(id))??order[mode].size;
  return [...rows.values()].sort((a,b)=>a.tier-b.tier || rank(a.id)-rank(b.id) || a.id-b.id);
}

/**
 * Each pick is null (pending) or a bracket index. Quantities and prices are
 * calculated per player first so purchases never pool personal turn-ins.
 * Optional extras and Dark Runes accept one flag or a flag per player.
 * recovery accepts a code or per-player codes, with undefined for role defaults.
 * slots is an array of 7 per-player slot override objects.
 * Deltas sum the individual differences from each preceding bracket.
 */
export function mixedQuote({picks,prices,bosses=5,optional=true,dark=false,recovery,slots,overrides}={}){
  if(!Array.isArray(picks) || picks.length!==players.length ||
    players.some((_,i)=>picks[i]!==null && (!Number.isInteger(picks[i]) || picks[i]<0 || picks[i]>=tiers.length)))
    throw new RangeError('Choose a valid bracket or null for each player');
  if(!Number.isSafeInteger(bosses) || bosses<1) throw new RangeError('Use a positive boss count');
  const flag=(value,i)=>Array.isArray(value)?value[i]:value;
  const byPlayer=picks.map((tier,player)=>tier===null?null:quote({
    tier,player,prices,bosses,overrides,optional:flag(optional,player),dark:flag(dark,player),
    recovery:flag(recovery,player),slots:slots?.[player]
  }));
  const personal=byPlayer.filter(Boolean);
  const buy=merge(personal,'buy'),pack=merge(personal,'pack');
  const packed=new Map(pack.map(r=>[r.id,r]));
  for(const row of pack){
    if(row.id===12662 || row.id===20520) {
      row.note=runeNote(row.byPlayer);
    } else row.note=tips.get(row.id)??row.note;
  }
  for(const row of buy){
    const related=row.forItems.map(id=>packed.get(id));
    const product=related[0];
    if(product.personal && !product.farm){
      const batches=related.map(p=>{
        const made=p.byPlayer.reduce((n,v)=>n+Math.ceil(v/p.batch)*p.batch,0);
        return made+' × '+p.name+(made!==p.q?' (pack '+p.q+')':'');
      });
      row.note='Turn in individually for '+batches.join(', ').replace(/\.$/,'')+'.';
    }
    else if(row.id===13456) row.note=product.reserves?'Includes '+product.reserves+' spare frost potion'+(product.reserves>1?'s.':'.'):product.note;
    else if(row.conjured) row.note=product.note;
    else if(row.farm) row.note='Farm personally. '+product.note;
    else if(product.batch>1) row.note=product.batch+' charges per bottle. '+product.note;
    else if(!row.flask) row.note=product.note;
  }
  const total=key=>personal.some(q=>q[key]===null)?null:personal.reduce((n,q)=>n+q[key],0);
  return {
    byPlayer,confirmed:personal.length,buy,pack,missing:buy.flatMap(r=>r.missing),
    dpsUnmodeled:[...new Set(personal.flatMap(q=>q.dpsUnmodeled))],
    upfront:total('upfront'),perBoss:total('perBoss'),dps:total('dps'),
    deltaUpfront:total('deltaUpfront'),deltaPerBoss:total('deltaPerBoss'),deltaDps:total('deltaDps')
  };
}
