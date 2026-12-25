// Rehearsal offsets. The actual pickup and the raid leader’s GO take priority.
export function openingCalls({role,deceit=true,items=[]}){
 const raid=role===0,tank=role===1,shadow=role===6;
 const calls=[];
 const add=(sec,heading,description,color='prot')=>calls.push([sec,heading,description,color,true]);
 const fury='Charge behind Jaketroll if ready or run in. White swings only. Hold abilities, oil and Flurry for GO. Ease in and watch threat.';
 if(raid)add(0,'Jaketroll charges first','Fury charge behind or run in. All three warriors start white swings. Fury hold abilities. Devotion up. Ronnie heals.');
 else if(tank)add(0,'Charge first','Start white swings. Switch to Defensive Stance with your shield. Both Fury warriors follow with white swings.');
 else if(role===2||role===3)add(0,'Follow Jaketroll',fury,'ot');
 else if(role===4)add(0,'Devotion Aura','Warriors start white swings. Hold attacks, oil and Flurry for GO.','ret');
 else if(role===5)add(0,'Check totem range','Cover the pickup spot and both priests. Hold attacks, oil and Flurry for GO.','juju');
 else if(shadow)add(0,'Wait for Jaketroll',deceit?'Wait for the call after Jaketroll’s buffs. If the boss ignores the clone, hold all damage for GO.':'Hold all damage for GO.','escape');
 else add(0,'Heal Jaketroll',deceit?'Stay in range as he follows the boss. Watch Tabbi during the pickup.':'Cover the tank as the warriors charge.','escape');
 if(raid||tank){
  if(deceit)add(1,'Jaketroll · Deceit','Place the clone 10 yd away in a clear lane. Follow within 5 yd in Defensive Stance, shield on.');
  const use=items.length?items.join(' + ')+' in melee. '+(items.length===2?'Check both buffs. ':''):'';
  add(2,items.length?'Jaketroll · Use buffs':'Jaketroll · Check rage',use+'Have 20 rage for Shield Slam.',items.length?'oil':'prot');
 }
 if(deceit){
  if(raid||tank||shadow)add(3,'Tabbi · One Mind Blast','Only on call if Chillhowl follows the clone. Cast once on Chillhowl. Cancel if pickup fails. Fade immediately if targeted.','escape');
  if(raid||tank)add(5,'Taunt → Shield Slam → Fade','After Mind Blast lands, Taunt within 5 yd if needed. Shield Slam at the clone with 20 rage. Tabbi fades on pickup or immediately if targeted.');
  if(shadow)add(5,'Fade on pickup','Fade once Jaketroll takes the boss, or immediately if targeted. Hold further damage for GO.','escape');
 }else if(raid||tank)add(3,'Jaketroll · Shield Slam','Shield Slam in melee with a shield and 20 rage. Build threat.');
 if(raid||tank)add(8,'Check threat',deceit?'Verify Jaketroll holds after the 3s Taunt. Recheck when Fade ends. Delay GO if unsure.':'Verify Jaketroll holds the boss. Delay GO if unsure.','juju');
 return calls;
}

export function openingPost(deceit){
 const start='0:00 Jake charges, Fury follow or run in. All warriors white swing. ';
 const pull=deceit?'Deceit 10 yd → Jake Flurry + oil if packed → if boss follows, call one Tabbi Mind Blast. After hit, Taunt ≤5 yd if needed → Shield Slam. Tabbi fades on pickup or if targeted. ':'Jake uses packed Flurry + oil and Shield Slam. ';
 return start+pull+'Ease into DPS on Jake’s GO ~0:15 if secure.';
}
