// Curves are expressed in units of each player's simulated DPS. No observed
// kill duration is used to resize a planned encounter.
import {recent,estimate,observations} from './squalls.js?v=2';
import {empirical} from './empirical.js?v=1';

const sum=a=>a.reduce((s,v)=>s+v,0);
const mean=a=>sum(a)/a.length;
const names=['normal','early','late','back'];
// index 0 is the sustained baseline. The other groups are separately
// centered so that an opener hold and movement loss are applied only once.
const bands=[[1,5],[6,3],[9,3],[12,4],[16,3]];
const bins=()=>Array(19).fill(0);
export function cell(windows,t,go=15){
 let last=-1;
 for(const w of windows){
  if(t<w.at)break;
  if(t<w.end){
   const a=t-w.at;
   return a<3?9+Math.floor(a):12+Math.min(3,Math.floor((a-3)/2));
  }
  last=w.end;
 }
 if(last>=0)return t<last+6?16+Math.floor((t-last)/2):0;
 return t<go?1+Math.min(4,Math.floor(t*5/go)):t<go+15?6+Math.floor((t-go)/5):0;
}
const phase=i=>i<9?0:i<12?1:i<16?2:3;
const dataCache=new Map(),profileCache=new Map(),testCache=new Map();
export function samples(mode='full-1'){
 if(dataCache.has(mode))return dataCache.get(mode);
 const meta=observations(recent,mode),out=[];
 for(const k of recent){
  const {cuts,damage}=empirical[k.code];
  const windows=k.windows.map(([a,b])=>({at:a/1000,end:(b??k.ms)/1000}));
  for(const [row,hits] of damage.entries()){
   const metaRow=meta[out.length],{sim,spec}=metaRow;
   const unitsByCell=bins(),spanByCell=bins(),points=[];
   for(let j=0;j<hits.length;j++){
    const dt=(cuts[j+1]-cuts[j])/1000,t=cuts[j]/1000;
    const c=cell(windows,t+dt/2);
    const exposure=dt*(spec==='Fury'?(cuts[j]>=k.execute?1.3:1)/1.06:1);
    unitsByCell[c]+=hits[j]/sim;
    spanByCell[c]+=exposure;
    points.push({t,dt,c,exposure,damage:hits[j]});
   }
   out.push({...metaRow,code:k.code,fight:k.fight,row,windows,ms:k.ms,points,unitsByCell,spanByCell});
  }
 }
 dataCache.set(mode,out);return out;
}
export function learn(rows){
 const factor=bins().fill(1),weight=bins(),units=bins();
 for(const row of rows)for(let i=0;i<factor.length;i++){
  weight[i]+=row.spanByCell[i];
  units[i]+=row.unitsByCell[i];
 }
 for(const [a,n] of bands){
  const span=weight.slice(a,a+n),damage=units.slice(a,a+n);
  if(!sum(span)||!sum(damage))continue;
  // Equivalent to twenty seconds at the band's mean. Smooth only within
  // a band, never across the cast or impact of a Smash.
  const center=sum(damage)/sum(span);
  const r=span.map((s,i)=>(damage[i]+20*center)/(s+20));
  const smooth=r.map((v,i)=>((r[i-1]??v)+2*v+(r[i+1]??v))/4);
  const avg=sum(smooth.map((v,i)=>v*span[i]))/sum(span);
  smooth.forEach((v,i)=>factor[a+i]=v/avg);
 }
 return {factor,weight,study:estimate(rows)};
}
export function shape(mode,spec){
 const key=mode+'/'+spec;
 if(!profileCache.has(key))profileCache.set(key,learn(samples(mode).filter(x=>x.spec===spec)));
 return profileCache.get(key).factor;
}
// Validation is conditional on the known cast and 20% times from the held-out
// report. It does not test the ability to forecast a new group's kill time.
export function validateCurves(mode='full-1'){
 if(testCache.has(mode))return testCache.get(mode);
 const all=samples(mode);
 const cases=all.map(x=>{
  const train=all.filter(y=>y.group!==x.group&&y.spec===x.spec);
  const {factor,study}=learn(train);
  const bins=Array.from({length:Math.ceil(x.ms/5000)},()=>({observed:0,flat:0,coarse:0,curve:0,span:0}));
  for(const p of x.points){
   const b=bins[Math.floor(p.t/5)];
   const ph=phase(p.c);
   const base=x.sim*p.exposure*study.normal*(ph?study[names[ph]]:1);
   b.observed+=p.damage;b.coarse+=base;b.curve+=base*factor[p.c];
   b.flat+=x.sim*p.dt*study.whole;b.span+=p.dt;
  }
  const error=(key,n)=>{
   if(!n)return Math.abs(sum(bins.map(b=>b.observed-b[key])))/(x.ms/1000);
   const errs=[];
   for(let i=0;i<bins.length;i+=n){
    const v=bins.slice(i,i+n),seconds=sum(v.map(b=>b.span));
    if(seconds>5*n-1e-6)errs.push(Math.abs(sum(v.map(b=>b.observed-b[key])))/seconds);
   }
   return mean(errs);
  };
  const scores=Object.fromEntries(['flat','coarse','curve'].map(k=>[k,[1,2,0].map(n=>error(k,n))]));
  return {x,bins,scores,trained:train.length};
 });
 const scores=Object.fromEntries(['flat','coarse','curve'].map(k=>[k,[0,1,2].map(i=>mean(cases.map(c=>c.scores[k][i])))]));
 const result={cases,scores,guilds:new Set(all.map(x=>x.group)).size};
 testCache.set(mode,result);return result;
}

