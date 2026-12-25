import {seven} from './guild-plan.js?v=6';
import {setupSeven} from './squalls.js?v=3';
import {newFit,setSim,forecast,sum} from './calibrate.js?v=4';
import {forecast as simple} from './pace.js?v=pull3';
import {windowsFor,pickupAt,tactics} from './tank-plan.js?v=1';

// Dec 25 seven-player WoWSims snapshot. Keep the standalone raid clock
// deterministic and independent of worker speed or a live armory connection.
const standard=[465.19888781440056,723.187114459315,542.5348433004975,580.2282132122607,704.1539012475143,621.0644196274226,0];
const reference=[467.86546,728.05423,545.29434,576.93688,712.24169,622.05782,0];
export function clockModel({first=41,go=15,finish=0,executeGain=.25,anchor=null,judged=null,threshold=null}={}){
 const windows=windowsFor(first);
 let model;
 if(finish>0||anchor)model=simple({first,go,finish,executeGain,anchor});
 else{
  const p=setupSeven(seven(),newFit());
  p.c.first=first;p.c.go=go;
  (finish===-1?reference:standard).forEach((v,i)=>setSim(p,i,v));
  const m=forecast(p);
  const hpAt=t=>Math.max(0,100*(1-sum(m.rows[Math.min(600,Math.floor(t))])/p.c.hp));
  model={hpAt,kill:m.kill??Infinity,execute:m.twenty,extra:windows[4].at,phases:windows.slice(0,4).map(({at,end},i)=>
   ({i,start:at,smash:end,enter:hpAt(at),exit:hpAt(end)}))};
 }
 const handoff=judged??pickupAt(windows,threshold??model.execute);
 const defense=tactics(windows,handoff,Math.min(600,Math.max(judged==null?0:240,model.kill)));
 return {...model,defense,handoff:defense.final};
}
