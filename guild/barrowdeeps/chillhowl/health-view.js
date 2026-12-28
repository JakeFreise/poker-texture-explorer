// HP is a step function. Keep the sharp drop from a hit even if a heal
// lands at the same timestamp, and stop each line on death or wipe.
const amount=n=>n==null?'—':Math.round(n).toLocaleString('en-US');
export function hpAtTime(p,t){
 let l=0,h=p.points.length-1;
 while(l<h){const j=Math.ceil((l+h)/2);if(p.points[j][0]<=t)l=j;else h=j-1}
 return p.points[l][1];
}
export function hpPath(p,until,a,b,reference=false){
 if(p.death)until=Math.min(until,p.death.t);
 if(until<a||b<=a)return '';
 const x=t=>(Math.min(b,t)-a)/(b-a)*1000;
 const y=h=>(100-h/p.max*100).toFixed(1);
 let d='M0 '+y(hpAtTime(p,a));
 for(const [t,h] of p.points){
  if(t<=a)continue;
  if(t>b||t>until)break;
  d+=' H'+x(t).toFixed(2)+' V'+y(h);
 }
 d+=' H'+x(until).toFixed(2);
 return (reference?'':'<path d="'+d+' V100 H0 Z" fill="currentColor" opacity=".09"/>')+
  '<path d="'+d+'" fill="none" stroke="'+(reference?'var(--dim)':'currentColor')+'" stroke-width="'+(reference?'1.5':'1.9')+'" '+(reference?'stroke-dasharray="4 3" opacity=".85"':'')+' vector-effect="non-scaling-stroke"/>';
}

export function sequenceHealth(screen,without,name,fmt){
 const trace=screen.trace,base=without.trace;
 if(!trace||!base)return '';
 const {end,death}=trace,max=screen.maxHp;
 const pct=t=>Math.min(t/end*100,100);
 const bands=screen.windows.map(({at,end},j)=>
  '<span class="rh-band" style="left:'+pct(at)+'%;width:'+(pct(end)-pct(at))+'%"><span>S'+(j+1)+'</span></span>').join('');
 const path=(r,ref)=>hpPath({...r,max},r.stop,0,end,ref);
 const outcome=death?'<span class="bad">Died at '+fmt(death.t)+'</span>':trace.stop<end?'Wipe at '+fmt(trace.stop):'Survived to '+fmt(end);
 const markers=trace.windows.map((w,j)=>'<i style="left:'+pct(w.at)+'%;top:'+(100-100*w.entry/max)+'%" title="Squall '+(j+1)+' · '+amount(w.entry)+' HP at entry"></i>').join('');
 return '<div class="rh-mini"><div class="apart wrap"><strong>'+name+' · HP on roll 1</strong><span>'+outcome+'</span></div>'+
  '<div class="rh-plot">'+bands+'<svg viewBox="0 0 1000 100" preserveAspectRatio="none" role="img" aria-label="'+name+' HP with this sequence and without Frost">'+
   path(base,true)+path(trace,false)+'</svg>'+markers+'</div>'+
  '<div class="rh-caption"><span class="ice">━ Selected</span><span>┄ Without Frost</span><span>Ronnie +'+amount(trace.ronnie)+'</span><span>VE +'+amount(trace.ve)+'</span><span>PW:S '+amount(trace.shield)+' absorbed</span></div></div>';
}
