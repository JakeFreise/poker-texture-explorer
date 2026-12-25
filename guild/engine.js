// Portable pricing logic. Input quotes are in copper per AH unit, all returned costs in gold.
import {players, tiers, steps, priorities, fallback} from './plan.js';

const sum = a => a.reduce((s,v) => s+v,0);
const empty = () => players.map(() => 0);
const gold = c => c/10000;
const DEMONIC = 12662, DARK = 20520, TUBER = 11951;
const price = (id, prices, overrides) => {
  // A zero ask or absent market is unpriced. An explicit zero override is guild supply.
  const supplied = Object.hasOwn(overrides,id) && Number.isSafeInteger(overrides[id]) && overrides[id]>=0;
  if (supplied) return overrides[id];
  const ask = prices?.[id];
  return Number.isSafeInteger(ask) && ask>0 ? ask : null;
};

function compile({player,tier,optional,dark}) {
  const packs = new Map();
  let dps = 0;
  for (let i=0; i<=tier; i++) {
    const priority = priorities[player]?.[i];
    const items = priority ? priority.map(id=>steps[i].find(s=>s.id===id)) : steps[i];
    for (const item of items) {
      if (item.optional && !optional) continue;
      const qty = item.n.map((n,j)=>player===-1 || j===player ? n : 0);
      if (!sum(qty)) continue;
      // +5 AP from the Firewater-to-Might upgrade is already incremental in the model.
      if (i>0) dps += sum(item.dps.filter((_,j)=>qty[j]));
      if (item.until!==undefined && tier>item.until) continue;
      const rune = item.id===DEMONIC;
      const id = rune && dark ? DARK : item.id;
      const farm = id===DEMONIC || id===TUBER;
      const name = rune ? (dark ? 'Dark Rune' : 'Demonic Rune') : item.name;
      const mats = rune || farm ? [{id,name,q:1}] : item.buy;
      const row = packs.get(id) || {
        id,name,q:0,tier:i,optional:item.optional,farm,byPlayer:empty(),reserves:0,
        dur:item.dur,cd:item.cd,flask:item.flask,batch:item.batch,personal:item.personal,
        markets:farm ? [] : mats.map(m=>m.id),mats
      };
      row.q += sum(qty);
      row.optional &&= item.optional;
      row.note = player===-1 ? item.tip : (item.tips[player] || item.tip);
      qty.forEach((n,j)=>{
        row.byPlayer[j] += n;
        if (n) row.reserves += item.reserves?.[j] || 0;
      });
      packs.set(id,row);
    }
  }
  return {packs,dps};
}

function shopNote(item,qty,batches,player) {
  const {id,name,batch,q,note} = item;
  if (item.farm) return 'Farm personally. '+note;
  if (id===DARK) return 'Replaces farmed Demonic Runes. Use at safe HP.';
  if (item.flask) return 'Skip if active. Lasts 2 hours through death.';
  if (item.personal) {
    const output = batches*batch;
    const trade = batch===1 ? qty+' for '+name.replace(/\.$/,'')+'.' :
      qty+' for '+output+' × '+name+'. Pack '+q+'.';
    const context = player===-1 ? ' Turn in individually.' : '';
    return trade+context+((item.optional || id===12460) ? ' '+note : '');
  }
  if (batch>1) return batch+' charges per bottle. '+note;
  if (id===13456 && player===-1) return 'Includes a spare for each warrior and Ronnie.';
  if (id===250333 && player===-1) return q===1 ? 'Ronnie only.' : 'One for Ronnie and three for backup healers.';
  return note;
}

function calculate(options) {
  const {player,bosses,prices,overrides} = options;
  const {packs,dps} = compile(options);
  const buys = new Map();
  const pack = [];
  for (const entry of packs.values()) {
    const {mats,...p} = entry;
    // Combine repeated tiers first, then round each person's purchases before summing.
    const turns = p.byPlayer.map(n=>Math.ceil(n/p.batch));
    const batches = sum(turns);
    const consumed = (p.q-p.reserves) / (p.flask ? bosses : 1);
    let batchCost = 0;
    p.missing = [];
    for (const m of mats) {
      const c = p.farm ? 0 : price(m.id,prices,overrides);
      if (c===null) p.missing.push(m.id);
      else batchCost += c*m.q;
      const row = buys.get(m.id) || {
        id:m.id,name:m.name,q:0,tier:p.tier,optional:p.optional,farm:p.farm,
        unit:c===null?null:gold(c),upfront:null,perBoss:c===null?null:0,
        byPlayer:empty(),missing:c===null?[m.id]:[],markets:p.farm?[]:[m.id],
        note:'',dur:p.dur,cd:p.cd,flask:p.flask,forItems:[]
      };
      row.forItems.push(p.id);
      row.optional &&= p.optional;
      row.q += batches*m.q;
      turns.forEach((n,j)=>row.byPlayer[j]+=n*m.q);
      const note = shopNote(p,batches*m.q,batches,player);
      row.note += (row.note ? ' ' : '')+note;
      if (c!==null) {
        row.upfront = gold(row.q*c);
        row.perBoss += gold(consumed*c*m.q/p.batch);
      }
      buys.set(m.id,row);
    }
    p.unit = p.missing.length ? null : gold(batchCost/p.batch);
    p.upfront = p.missing.length ? null : gold(batchCost*batches);
    p.perBoss = p.missing.length ? null : gold(batchCost*consumed/p.batch);
    if (p.id===250333 && player===-1) p.note = p.q===1 ? 'Ronnie only.' : 'One for Ronnie and three for backup healers.';
    if (p.batch>1 && !p.personal) p.name += ' (charge)';
    pack.push(p);
  }
  const buy = [...buys.values()];
  const missing = buy.flatMap(r=>r.missing);
  return {buy,pack,missing,dps,
    upfront:sum(buy.map(r=>r.upfront??0)),
    perBoss:sum(buy.map(r=>r.perBoss??0))
  };
}

/**
 * player is a zero-based roster index (-1 = raid). tier is inclusive, 0..2.
 * Input prices and overrides are integer copper by market id. All output money is gold.
 * Missing asks return null on affected rows and deltas. Totals remain known subtotals.
 */
export function quote({player=-1,tier=2,prices=fallback.prices,bosses=5,optional=true,dark=false,overrides={}}={}) {
  if (!Number.isInteger(player) || player < -1 || player>=players.length) throw new RangeError('Invalid player');
  if (!Number.isInteger(tier) || tier<0 || tier>=tiers.length) throw new RangeError('Invalid bracket');
  if (!Number.isSafeInteger(bosses) || bosses<1) throw new RangeError('Use a positive boss count');
  const opts = {player,tier,prices,bosses,optional,dark,overrides:overrides??{}};
  const current = calculate(opts);
  const before = tier ? calculate({...opts,tier:tier-1}) : {missing:[],upfront:0,perBoss:0,dps:0};
  const incomplete = current.missing.length || before.missing.length;
  return {...current,
    deltaUpfront:incomplete ? null : current.upfront-before.upfront,
    deltaPerBoss:incomplete ? null : current.perBoss-before.perBoss,
    deltaDps:current.dps-before.dps
  };
}
