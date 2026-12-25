import {ragePlan,manualBlock} from './opener.js?v=pull6';
// Item names and ability names are for the English Forever client.
// Restrict Prep to the opening charges selected in the shopping matrix.
export function pullMacros({flurry,oil}){
 const prep=[
  '#showtooltip Bloodrage',
  '/cast [combat,nostance:2] Defensive Stance',
  '/cast [combat,stance:2] Bloodrage',
  flurry&&'/use [@player,combat,stance:2] Juju Flurry',
  '/cast [combat,stance:2] Berserking',
  oil&&'/castsequence [combat,stance:2] reset=combat Oil of Immolation, null'
 ].filter(Boolean).join('\n');
 const swap=[
  '#showtooltip',
  '/startattack [harm,nodead]',
  '/castsequence [combat,stance:2,harm,nodead] reset=combat Taunt, Shield Slam, Sunder Armor, Heroic Strike, null'
 ].join('\n');
 return {prep,swap};
}

export function tankMacros(el,{flurry=false,oil=false,deceit=true,show=true}={}){
 el.hidden=!show;
 if(!show)return;
 const key=[flurry,oil,deceit].join('/');
 if(el.dataset.kit===key)return;
 el.dataset.kit=key;
 const {prep,swap}=pullMacros({flurry,oil});
 const cards=[['Prep',prep,'Press after '+(deceit?'Deceit':'Charge')+' until the buffs appear. The first press may change stance. '+(flurry?'Carry Cache of Mau’ari. ':'Opening Juju Flurry omitted for this kit. ')+(oil?'The oil step is once per combat. Refresh oil separately.':'Opening oil omitted for this kit.')]];
 if(deceit)cards.push(['Swap',swap,'Press repeatedly on arrival, one successful step per press. Stay in Defensive Stance with a shield. Heroic Strike replaces your next white swing. If a boss hit is imminent and you have less than 22 rage after Sunder, pause and cover it first.']);
 el.innerHTML='<summary>Jaketroll · '+(deceit?'Prep and Swap macros':'Prep macro · direct pull')+'</summary>'+
  '<p class="macroRoute">'+(deceit?'Charge → Deceit at 10 yd → Prep → Swap on arrival':'Charge → Prep → Shield Slam → Sunder Armor → Heroic Strike if ready')+'</p>'+
  '<p>English client · Test on trash before the boss. Check your buffs and actual threat. '+(deceit?'If already tanking or Taunt is unavailable, use your normal abilities.':'Skip the Taunt sequence on a direct pull.')+'</p>'+
  '<div class="macroCards">'+cards.map(([label,code,note])=>'<section><div><b>'+label+'</b><span>'+code.length+' / 255</span><button type="button" aria-label="Copy '+label+' macro">Copy '+label+'</button></div><textarea rows="'+(label==='Prep'?9:7)+'" readonly spellcheck="false" aria-label="'+label+' macro">'+code+'</textarea><p>'+note+'</p></section>').join('')+'</div>'+
  '<p><b>'+ragePlan+'</b> Assumes 3/3 Focused Rage and no cost reductions from Improved Sunder Armor or Improved Heroic Strike.</p>'+
  '<p class="macroRoute">'+manualBlock+'</p>'+
  '<p>'+ (deceit?'Switch to manual abilities if Swap stalls or Taunt misses. ':'')+'The final null prevents looping. The sequence resets on combat change. Check the copied version after any kit change.</p><p role="status"></p>';
 const status=el.querySelector('[role=status]');
 el.querySelectorAll('button').forEach((button,i)=>{
  button.onclick=async()=>{
   const area=el.querySelectorAll('textarea')[i];
   try{await navigator.clipboard.writeText(area.value);status.textContent=cards[i][0]+' copied. Paste into a new /macro slot.'}
   catch{area.focus();area.select();status.textContent='Copy the selected text into a new /macro slot.'}
  };
 });
}
