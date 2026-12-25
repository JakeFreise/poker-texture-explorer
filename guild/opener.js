// Seconds are rehearsal marks. Boss movement and the raid leader's calls win.
const prepList=items=>['Bloodrage',...items.filter(x=>x.includes('Flurry')),'Berserking',...items.filter(x=>!x.includes('Flurry'))].join(' + ');
export const setupSunders='Theythem ×2 + Alpaca ×3. Stop at five shared stacks, cover misses, then pool rage.';
export const ragePlan='17 rage for Shield Slam · 29 through Sunder · 41 with Heroic Strike.';
export const manualBlock='Use Shield Block separately for 10 rage before the next boss swing.';
export const snap='Taunt within 5 yd if needed → Shield Slam → Sunder Armor → Heroic Strike. '+manualBlock;
export const direct='Shield Slam → Sunder Armor → Heroic Strike if ready. '+manualBlock;
export const shadow='Mind Blast → Shadow Word: Pain → Devouring Plague → Shadow Word: Death if safe → Vampiric Embrace → Mind Blast when ready → Mind Flay.';
export const priestRule='Fade on pickup at the first free global, sooner if targeted. Resume where you left off once safe.';
export const hybrid='Light damage only while Chillhowl follows the clone. Back off at Taunt. Check threat and save burst, oil and Flurry for GO.';
export const roleNotes=[
 'Charge first in Defensive Stance with a shield. Place Deceit 10 yd away and follow. Press Prep for Bloodrage, assigned Juju Flurry, Berserking and assigned oil. Repeat Swap on arrival. '+snap+' '+ragePlan,
 'Charge behind Jaketroll if ready or run in. Bloodrage on contact. Land two Sunders. Cover misses if needed. At five shared stacks, pool rage. Ease in after pickup and save burst for GO.',
 'Charge behind Jaketroll if ready or run in. Bloodrage on contact. Land up to three Sunders. Stop at five shared stacks and pool rage. Ease in after pickup and save burst for GO.',
 hybrid+' Keep Devotion up.',
 hybrid+' Check totem coverage as he moves.',
 'Begin on the clone call only. '+shadow+' '+priestRule+' Death costs 30% max HP on a surviving target.',
 'Stay in range of Jaketroll as he moves. Watch both Fury health bars after Bloodrage and Tabbi after Shadow Word: Death.'
];
export function openingSummary(deceit,items){
 const use=prepList(items);
 return [
  ['Charge · Five shared Sunders','Jaketroll first. Fury follow, Bloodrage and Sunder. '+setupSunders],
  deceit?['Deceit · 10 yd','Jake follows, presses Prep ('+use+') and pools rage. On a chase, Tabbi starts the Shadow combo. Bongclam and Ruth hit lightly.']:
   ['Direct pull','Jake uses Prep ('+use+') and builds threat. Tabbi, Bongclam and Ruth hold for GO.'],
  deceit?['Arrival · Swap','Jake repeats Swap immediately. Tabbi fades. Hybrids back off. Fury ease in once stable. Jake times Shield Block separately. Burst only on GO.']:
   ['Threat check',direct+' Check threat before calling GO.']
 ];
}
export function openingCalls({role,deceit=true,items=[],pickup=null}){
 const raid=role===0, tank=role===1, fury=role===2||role===3;
 const hybridRole=role===4||role===5, priest=role===6, healer=role===7;
 const calls=[];
 const add=(sec,h,d,c='prot')=>calls.push([sec,h,d,c,true]);
 const at=deceit?(pickup??5):3;
 const use=prepList(items);
 if(raid)add(0,'Charge · Fury Bloodrage','Jake first. Fury charge if ready or run in. Bloodrage on contact, then Sunder. '+setupSunders);
 if(tank)add(0,'Charge first','Charge in Defensive Stance with a shield. Keep swinging. Fury handle the initial Sunders.');
 if(fury)add(0,'Charge → Bloodrage → Sunder',roleNotes[role-1],'ot');
 if(hybridRole)add(0,role===4?'Devotion Aura':'Check totem coverage',deceit?'Wait for the clone to draw Chillhowl. No burst.':'Hold damage until GO.',role===4?'ret':'juju');
 if(priest)add(0,'Prepare Shadow opener',deceit?'Wait for the clone call. Cancel early casts if Chillhowl ignores it.':'Wait for GO. Help Ronnie if called.','escape');
 if(healer)add(0,'Cover the warriors',roleNotes[6],'escape');
 if(deceit){
  if((raid||tank)&&at>1)add(1,'Jaketroll · Deceit','Place the clone 10 yd away. Stay within 5 yd in Defensive Stance, shield on. Take over on arrival, even if early.');
  if(hybridRole&&at>1)add(1,'Chase · Light damage',hybrid,role===4?'ret':'juju');
 }
 if((raid||tank)&&at>2)add(2,'Jaketroll · Prep',use+' in melee if time allows. '+ragePlan+' Pickup comes first.','oil');
 if(fury&&at>3)add(3,'Check shared stacks',role===2?'Two landed? Pool rage unless covering a miss. Stop at five total.':'Take the fifth stack if needed. Stop at five total and pool rage.','ot');
 if(deceit&&at>3&&(raid||tank||priest))add(3,'Tabbi · Mind Blast → combo',priest?shadow+' Pause for Fade at pickup.':'Only on a chase. Tabbi starts Mind Blast → Pain → Plague. Bongclam and Ruth hit lightly. Take over on arrival.','escape');
 if(raid||tank){
  const title=deceit?(pickup===null?'On arrival · Swap':'Pickup marked'):'Direct pickup';
  const detail=deceit?'Repeat Swap. Taunt within 5 yd if needed → Shield Slam. Tabbi fades. Hybrids ease off. Watch the boss swing timer.':'Shield Slam now. Build threat in Defensive Stance. Watch the boss swing timer.';
  add(at,title,detail);
  add(at+2,'Jaketroll · Next global','Sunder Armor → queue Heroic Strike (12). '+manualBlock+' If the hit is imminent, save 10 first.','ot');
 }
 if(deceit){
  if(priest)add(at,'Pickup · Fade',priestRule+' Skip Death at low HP.','escape');
  if(healer)add(at,'Watch pickup','Cover Jaketroll and Tabbi. Death can cost Tabbi 30% max HP.','escape');
  if(hybridRole)add(at,'Taunt · Ease off','Check threat as Jake takes over. Wait for GO before using burst, oil or Flurry.','ot');
 }
 if(fury)add(at,'Pickup · Check threat','Finish missing stacks if safe. At five pool, then spend slowly once Jake holds. No burst until GO.','ot');
 if(raid||tank||fury||hybridRole)add(at+3,'Check threat',deceit?'Verify Jake holds after the 3s Taunt. Fury ease in. Watch threat again when Fade and the clone end. Delay GO if unsure.':'Verify Jaketroll holds the boss. Delay GO if unsure.','juju');
 return calls;
}
export function openingPost(deceit,role=0,items=['Flurry','oil']){
 const pull='Jake charges. Fury follow → Bloodrage → Sunder. '+setupSunders;
 const use=prepList(items);
 const plan=deceit?'Deceit 10 yd. Prep ('+use+'). Chase → Tabbi combo, Bongclam + Ruth light DPS. No chase? Hold DPS. Arrival → Swap. '+snap+' Tabbi fades. Hybrids ease off.':'Jake uses '+use+'. '+direct+' Others hold burst.';
 const combo=deceit&&(!role||role===6)?'\nTabbi • '+shadow+' Pause for Fade.':'';
 return pull+'\n'+plan+combo+'\nFury ease in after pickup. Burst on Jake’s GO ~0:15 if secure.';
}
