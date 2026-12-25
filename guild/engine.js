import {recoveryFor} from './recovery.js?v=pull3';
// Portable pricing logic. Input quotes are in copper per AH unit, all returned costs in gold.
import {alternatives} from './alternatives.js?v=pull3';
import {players, tiers, steps, priorities, fallback} from './plan.js?v=walls1';

const sum = a => a.reduce((s,v) => s+v,0);
const empty = () => players.map(() => 0);
const gold = c => c/10000;
const DEMONIC = 12662, DARK = 20520, TUBER = 11951, STONE = 9421;
const recoveryItems = [
  {id:DEMONIC,name:'Demonic Rune',q:2,farm:true},
  {id:DARK,name:'Dark Rune',q:2,farm:false},
  {id:TUBER,name:'Whipper Root Tuber',q:2,farm:true},
  {id:STONE,name:'Major Healthstone',q:1,farm:true,conjured:true}
];

export function runeNote(byPlayer) {
  return 'Restores mana at a cost of 600–1,000 HP. Use at safe HP only. Warriors gain no mana.' +
    (byPlayer[3]?' Bongclam should skip it before tanking.':'');
}

// Insert one recovery slot at the player's original shopping priority, even
// when their selection differs from the role default. In raid mode either
// source row may contribute to the same replacement item.
function addRecovery(packs,item,qty,recovery,dark) {
  const code=recoveryFor(item.id===TUBER?0:3,recovery??(item.id===TUBER?2:dark?1:0));
  const {id,name,q,farm,conjured}=recoveryItems[code];
  const row=packs.get(id) || {
    id,name,q:0,tier:0,optional:false,farm,byPlayer:empty(),reserves:0,
    dur:'Instant',cd:'2m',flask:false,batch:1,personal:id===TUBER,
    markets:farm?[]:[id],mats:[{id,name,q:1}]
  };
  qty.forEach((n,j)=>{if(n){row.q+=q;row.byPlayer[j]+=q}});
  if(conjured) {
    row.conjured=true;
    row.note='Ask a warlock to conjure one per player. Unique. Restores 1,800 HP.';
  } else if(id===TUBER) {
    row.note='Heal 875–1,125 HP. Use only if hurt and ready. Keep moving during Squall.';
  } else {
    row.note=runeNote(row.byPlayer);
  }
  packs.set(id,row);
}
const price = (id, prices, overrides) => {
  // A zero ask or absent market is unpriced. An explicit zero override is guild supply.
  const supplied = Object.hasOwn(overrides,id) && Number.isSafeInteger(overrides[id]) && overrides[id]>=0;
  if (supplied) return overrides[id];
  const ask = prices?.[id];
  return Number.isSafeInteger(ask) && ask>0 ? ask : null;
};

// Slots represent mutually exclusive choices. A signed dose ID selects the
// smaller package of a repeat-use item. It never reaches the auction feed.
const AP=12820, FLASK=13510, FOOD=250081, FLURRY=12450, OIL=8956;
const aliases=new Map([
  [12460,AP],[13511,FLASK],[13512,FLASK],[274274,FLASK],
  [249870,FOOD],[13933,FOOD],[250071,FOOD]
]);
const altById=new Map(alternatives.map(a=>[a.id,a]));
export function slotKey(id) {
  if(Number(id)===-1)return OIL;
  const item=Math.abs(Number(id));
  return aliases.get(item) ?? altById.get(item)?.slot ?? item;
}

const slotPlan=new Map();
for(const [i,group] of steps.entries()) for(const item of group) {
  if(item.id===TUBER || item.id===DEMONIC) continue;
  const key=slotKey(item.id);
  if(!slotPlan.has(key)) slotPlan.set(key,[]);
  slotPlan.get(key).push({i,item});
}

// Resolve choices against all brackets. Unknown or cross-slot inputs leave
// the original plan intact. Recovery remains independent of these overrides.
function resolveSlots(slots,player) {
  const chosen=new Map();
  for(const [key,value] of Object.entries(slots??{})){
    const slot=Number(key),plan=slotPlan.get(slot);
    if(!plan || !Number.isSafeInteger(value)) continue;
    const base=players.map((_,j)=>sum(plan.map(({i,item})=>!i && item.n[j]?item.dps[j]:0)));
    if(value===0) {chosen.set(slot,{base});continue}
    const oneOil=slot===OIL && value===-1 && player===3;
    if(value<0 && !oneOil && value!==-FLURRY && value!==-OIL) continue;
    if(slotKey(value)!==slot) continue;
    const id=oneOil?OIL:Math.abs(value);
    const entries=plan.filter(r=>r.item.id===id);
    const eligible=players.map((_,j)=>Math.max(...plan.map(r=>r.item.n[j])));
    let selected;
    const unknown=empty().map(()=>false);
    if(entries.length){
      const active=oneOil?entries.filter(r=>r.i===0):value===-OIL?entries.filter(r=>r.i<=1):value<0?entries.slice(0,1):entries;
      const n=players.map((_,j)=>sum(active.map(r=>r.item.n[j])));
      const dps=players.map((_,j)=>{
        // The plan charges Firewater for the first 35 AP, then credits only
        // the extra 5 AP on the Might row. Include both when forcing Might.
        const rows=id===12460?plan:active;
        return sum(rows.map(r=>r.item.n[j]?r.item.dps[j]:0));
      });
      if(slot===FOOD || slot===FLASK){
        // Items originally intended for a different class can be purchased
        // but the model has no DPS coefficient for that combination.
        for(const j of players.keys()) if(!n[j]) {n[j]=1;unknown[j]=true}
      }
      // One item can be required for one role but optional for another.
      // Use the last contributing dose for this player's label and notes.
      const role=active.filter(r=>player===-1 ? !r.item.optional : r.item.n[player]);
      selected={...(role.at(-1)??active.at(-1)).item,n,dps};
    } else {
      const alt=altById.get(id);
      if(!alt || alt.slot!==slot) continue;
      const dps=players.map((_,j)=>{
        if(Number.isFinite(alt.dps?.[j])) return alt.dps[j];
        unknown[j]=true;
        return 0;
      });
      selected={
        id,name:alt.name,batch:slot===18262?1:(alt.batch??1),personal:false,
        n:eligible,dps,tip:alt.tip??'',tips:[],flask:slot===FLASK,
        dur:alt.dur??(slot===FLASK?'2h':slot===FOOD?'15m':'—'),cd:alt.cd??'—',
        buy:[{id,name:alt.name,q:1}]
      };
    }
    chosen.set(slot,{base,selected,unknown});
  }
  return chosen;
}

function compile({player,tier,optional,dark,recovery,chosen}) {
  const packs = new Map(), handled=new Set(), dpsUnmodeled=[];
  let dps = 0;
  const last=chosen.size?steps.length-1:tier;
  for (let i=0; i<=last; i++) {
    const priority = priorities[player]?.[i];
    const items = priority ? priority.map(id=>steps[i].find(s=>s.id===id)) : steps[i];
    for (const original of items) {
      const key=slotKey(original.id),edit=chosen.get(key);
      let item=original;
      if(edit) {
        if(handled.has(key)) continue;
        handled.add(key);
        // DPS is measured against the original Bare Minimum. Skipping
        // Mongoose, for example, removes its baseline contribution.
        dps-=player===-1?sum(edit.base):edit.base[player];
        if(!edit.selected) continue;
        item=edit.selected;
      } else if(i>tier || (item.optional && !optional)) continue;
      const qty = item.n.map((n,j)=>player===-1 || j===player ? n : 0);
      if (!sum(qty)) continue;
      if (edit || i>0) dps += sum(item.dps.filter((_,j)=>qty[j]));
      if (edit?.unknown.some((u,j)=>u && qty[j])) dpsUnmodeled.push(item.id);
      if (!edit && item.until!==undefined && tier>item.until) continue;
      if (item.id===TUBER || item.id===DEMONIC) {
        addRecovery(packs,item,qty,recovery,dark);
        continue;
      }
      const {id,name,buy:mats} = item;
      const row = packs.get(id) || {
        id,name,q:0,tier:Math.min(i,tier),optional:item.optional??false,farm:false,byPlayer:empty(),reserves:0,
        dur:item.dur,cd:item.cd,flask:item.flask,batch:item.batch,personal:item.personal,
        markets:mats.map(m=>m.id),mats
      };
      row.q += sum(qty);
      row.optional &&= Boolean(item.optional);
      row.note = player===-1 ? item.tip : (item.tips[player] || item.tip);
      qty.forEach((n,j)=>{
        row.byPlayer[j] += n;
        if (n) row.reserves += item.reserves?.[j] || 0;
      });
      packs.set(id,row);
    }
  }
  return {packs,dps,dpsUnmodeled};
}

function shopNote(item,qty,batches,player) {
  const {id,name,batch,q,note} = item;
  if (item.conjured) return note;
  if (item.farm) return 'Farm personally. '+note;
  if (id===DARK) return note;
  if (item.flask) return 'Skip if active. Lasts 2 hours through death.';
  if (item.personal) {
    const output = batches*batch;
    const trade = batch===1 ? qty+' for '+name.replace(/\.$/,'')+'.' :
      qty+' for '+output+' × '+name+'. Pack '+q+'.';
    const context = player===-1 ? ' Turn in individually.' : '';
    return trade+context+((item.optional || id===12460) ? ' '+note : '');
  }
  if (batch>1) return batch+' charges per bottle. '+note;
  if (id===13456 && player===-1) return 'Includes a spare for each warrior and priest.';
  if (id===250333 && player===-1) return q===1 ? 'Ronnie only.' : 'One for Ronnie and three for backup healers.';
  return note;
}

function calculate(options) {
  const {player,bosses,prices,overrides} = options;
  const {packs,dps,dpsUnmodeled} = compile(options);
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
      if(p.conjured) row.conjured=true;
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
  return {buy,pack,missing,dps,dpsUnmodeled,
    upfront:sum(buy.map(r=>r.upfront??0)),
    perBoss:sum(buy.map(r=>r.perBoss??0))
  };
}

/**
 * player is a zero-based roster index (-1 = raid). tier is inclusive, 0..2.
 * recovery = 0 Demonic, 1 Dark, 2 Tuber, 3 Major Healthstone. Omit for role defaults.
 * slots maps slotKey(itemId) to a full item ID, 0 to skip, or -8956/-12450
 * for the smaller dose. Omitted slots follow the selected bracket.
 * dpsUnmodeled lists selected effects without a DPS coefficient for this role.
 * Input prices and overrides are integer copper by market id. All output money is gold.
 * Missing asks return null on affected rows and deltas. Totals remain known subtotals.
 */
export function quote({player=-1,tier=2,prices=fallback.prices,bosses=5,optional=true,dark=false,recovery,slots,overrides={}}={}) {
  if (!Number.isInteger(player) || player < -1 || player>=players.length) throw new RangeError('Invalid player');
  if (!Number.isInteger(tier) || tier<0 || tier>=tiers.length) throw new RangeError('Invalid bracket');
  if (!Number.isSafeInteger(bosses) || bosses<1) throw new RangeError('Use a positive boss count');
  if (recovery!==undefined && (!Number.isInteger(recovery) || !recoveryItems[recovery])) throw new RangeError('Invalid recovery item');
  const opts = {player,tier,prices,bosses,optional,dark,recovery,chosen:resolveSlots(slots,player),overrides:overrides??{}};
  const current = calculate(opts);
  const before = tier ? calculate({...opts,tier:tier-1}) : {missing:[],upfront:0,perBoss:0,dps:0};
  const incomplete = current.missing.length || before.missing.length;
  return {...current,
    deltaUpfront:incomplete ? null : current.upfront-before.upfront,
    deltaPerBoss:incomplete ? null : current.perBoss-before.perBoss,
    deltaDps:current.dps-before.dps
  };
}
