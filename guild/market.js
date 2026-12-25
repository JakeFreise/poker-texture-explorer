import {alternatives,altSample} from './alternatives.js?v=raid2';
import {marketIds,fallback as base} from './plan.js?v=raid2';

export const house='us-2-113', source='https://auctionhouse.tk.gg/m/'+house;
export const HOUR=3600000, api='https://auctionhouse.tk.gg/api/m/'+house;
const fallback={...base,prices:{...base.prices,...altSample}};
const cacheKey='chillhowl.ah.'+house+'.v4';

export function normalize(body) {
  if(body?.house?.key!==house || body.house.grp!==1 || !Number.isSafeInteger(body.t) ||
     body.t<=0 || body.t>Date.now()+300000 || !Array.isArray(body.f) ||
     !body.f.includes('ask') || !Array.isArray(body.items)) throw Error('Invalid market snapshot');
  const prices={}, depth={}, listed={}, medians={};
  const ids=new Set([...marketIds,...alternatives.map(a=>a.id)]);
  for(const row of body.items) {
    if(!ids.has(row.id)||!Array.isArray(row.o)) continue;
    for(const [key,obj] of [['ask',prices],['depth5',depth],['listed',listed],['median',medians]]) {
      const val=row.o[body.f.indexOf(key)];
      if(Number.isSafeInteger(val) && (val>0 || (key!=='ask' && val===0))) obj[row.id]=val;
    }
  }
  if(!Object.keys(prices).length) throw Error('No raid items in feed');
  return {market:house,t:body.t,prices,depth,listed,medians};
}

export function readSaved(key,def) {
  try {return JSON.parse(localStorage.getItem(key))??def} catch { return def }
}
export function save(key,v) {
  try {localStorage.setItem(key,JSON.stringify(v));return true} catch {return false}
}
function readMarket() {
  const old=readSaved(cacheKey,null);
  return old?.market===house && old.t>=fallback.t && old.t<Date.now()+300000 && old.prices && old.checked<=Date.now() ? old : fallback;
}
export function startPrices(render) {
  let current=readMarket(), timer, busy=false, lastTry=0;
  function show(state) {render(current,state)}
  function schedule(){
    clearTimeout(timer);
    timer=setTimeout(refresh,Math.max(5000,Math.max(current.checked||0,lastTry)+HOUR-Date.now()+50));
  }
  async function refresh() {
    if(busy) return;
    const old=readMarket();
    if(old.checked && old.t>=current.t && old.checked>(current.checked||0)) current=old;
    if(Date.now()-Math.max(lastTry,current.checked||0)<HOUR) {
      show(current.checked?'saved':'offline');schedule();return;
    }
    if(document.hidden) return;
    lastTry=Date.now();busy=true;show('checking');
    const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),18000);
    try{
      const response=await fetch(api,{credentials:'omit',signal:controller.signal});
      if(!response.ok) throw Error('Market unavailable');
      const fresh=normalize(await response.json());
      if(fresh.t<current.t) throw Error('Old snapshot');
      current={...fresh,checked:Date.now()};
      save(cacheKey,current);
    }catch {clearTimeout(timeout);busy=false;schedule();show('offline');return}
    clearTimeout(timeout);busy=false;schedule();show('fresh');
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
  window.addEventListener('storage',e=>{if(e.key===cacheKey)refresh()});
  if(document.hidden) show(current.checked?'saved':'offline');
  refresh();
  return ()=>{ if(!busy && Date.now()-lastTry>HOUR) refresh() };
}
