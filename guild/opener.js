// Rehearsal offsets. The actual pickup and the raid leader’s GO take priority.
export function openingCalls({role,deceit=true,items=[]}){
 const raid=role===0,tank=role===1,shadow=role===6;
 const calls=[];
 const add=(sec,heading,description,color='prot')=>calls.push([sec,heading,description,color,true]);
 const fury='Charge immediately behind Jaketroll if available. Otherwise run in. Stop auto-attacks. Hold DPS for GO.';
 if(raid)add(0,'Jaketroll charges first','Fury charge behind if ready or run in, then stop autos. Devotion up. Ronnie heals. Hold DPS.','prot');
 else if(tank)add(0,'Charge first','Switch to Defensive Stance with your shield. Fury follow. Hold the GO call.');
 else if(role===2||role===3)add(0,'Follow Jaketroll',fury,'ot');
 else if(role===4)add(0,'Devotion Aura','Let the warriors enter first. Hold attacks, oil and Flurry for GO.','ret');
 else if(role===5)add(0,'Check totem range','Cover the pickup spot and both priests. Hold attacks, oil and Flurry for GO.','juju');
 else if(shadow)add(0,'Wait for Jaketroll',deceit?'Wait for the clone call. If the boss ignores it, hold all damage for GO.':'Hold all damage for GO.','escape');
 else add(0,'Heal Jaketroll',deceit?'Stay in range as he follows the boss. Watch Tabbi during the pickup.':'Cover the tank as the warriors charge.','escape');

 if(deceit){
  if(raid||tank)add(1,'Jaketroll · Deceit','Place the clone within 10 yd in a clear lane. Follow within 5 yd in Defensive Stance, shield on.');
  if(raid||tank||shadow)add(2,'Tabbi · One Mind Blast','Only on call if Chillhowl follows the clone. Cast once on Chillhowl. Cancel if pickup fails. Fade immediately if targeted.','escape');
 }
 if(raid||tank){
  const use=items.length?items.join(' + ')+' in melee'+(deceit?' during the cast':'')+'. '+(items.length===2?'Check both buffs. ':''):'';
  add(3,items.length?'Jaketroll · Use buffs':'Jaketroll · Check rage',use+'Have 20 rage for Shield Slam.',items.length?'oil':'prot');
  if(deceit)add(4,'Jaketroll · Taunt','After Mind Blast lands, Taunt within 5 yd in Defensive Stance if Chillhowl is targeting someone else.');
  else add(4,'Jaketroll · Shield Slam','Shield Slam in melee with a shield and 20 rage. Build threat.');
 }
 if(deceit){
  if(raid||tank)add(5,'Shield Slam → Fade','Jaketroll uses Shield Slam on contact at the clone with shield and 20 rage. Tabbi fades on pickup or immediately if targeted.','prot');
  if(shadow)add(5,'Fade on pickup','Fade once Jaketroll takes the boss, or immediately if targeted. Hold further damage for GO.','escape');
 }
 if(raid||tank)add(7,'Check threat',deceit?'Verify Jaketroll holds after the 3s Taunt. Recheck when Fade ends. Delay GO if unsure.':'Verify Jaketroll holds the boss. Delay GO if unsure.','juju');
 return calls;
}

export function openingPost(deceit){
 const start='0:00 Jaketroll charges. Fury charge behind if ready or run in, then stop autos. ';
 const pull=deceit?'Deceit ≤10 yd. If boss follows, call one Tabbi Mind Blast. Jake uses oil + Flurry if packed. After hit, Taunt ≤5 yd if needed → Shield Slam. Tabbi fades on pickup or if targeted. ':'Jake uses packed oil + Flurry and Shield Slam. ';
 return start+pull+'DPS wait for Jake’s GO ~0:15 if secure.';
}
