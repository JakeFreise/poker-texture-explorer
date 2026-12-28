// Forever item → spell mapping from wow/items-052e1a55.gz, consumables type 1.
// The spell table supplies DurationMs and effects. Base ranges are rounded
// BasePoints × (1 ± Variance/2), before modifiers and resource caps.
// https://github.com/wowsims/forever/blob/f93a49063371fca6ffd103c916e86085a5de4e9d/sim/core/spelldata/spells_auto_gen.go
// https://github.com/wowsims/forever/blob/f93a49063371fca6ffd103c916e86085a5de4e9d/docs/consumables.md
// Cross-checked against aura and resource logs in engine-68bc0878.gz.
// Duration is effect uptime in seconds, independent of the potion cooldown.
const effects=new Map();
function add(ids,duration,note,extra={}){
 for(const id of ids)effects.set(id,{duration,note,...extra});
}

// Percent ranges are points of the target's maximum resource (20 = 20%).
function restore(ids,health,mana,limit='',percent=false){
 const gains=[],fields={};
 if(percent)fields.percent=true;
 for(const [key,range] of [['health',health],['mana',mana]]){
  if(!range)continue;
  fields[key]=range;
  gains.push((percent?range[0]+'% of maximum':range.join('–'))+' '+key);
 }
 add(ids,0,limit+'Restores '+gains.join(' and ')+'.',fields);
}

restore([118,268881],[88,113]);
restore([858,268882],[175,225]);
restore([929,268883],[350,450]);
restore([1710],[569,731]);
restore([3928,18839],[875,1125]);
restore([13446],[1313,2188]);
restore([282011],[30,30],null,'',true);
restore([2455,3087],null,[140,180]);
restore([1072,3385],null,[280,360]);
restore([3827],null,[455,585]);
restore([6149],null,[700,900]);
restore([13443,18841],null,[900,1500]);
restore([13444],null,[1350,2250]);
restore([282013],null,[20,20],'',true);
restore([2456],[113,188],[90,150]);
restore([9144],[1,1875],[1,1875]);
restore([14894],[875,1125],[900,1500]);
restore([18253],[1800,2200],[1440,1760]);
restore([274935],[900,1100],[720,880]);

// These five spells have location restrictions even though WoWSims will
// cast them in a benchmark. See spells 21393–21396 and 1259231.
restore([17348],[1225,1575],null,'Battlegrounds only. ');
restore([17349],[700,900],null,'Battlegrounds only. ');
restore([17351],null,[980,1260],'Battlegrounds only. ');
restore([17352],null,[560,720],'Battlegrounds only. ');
restore([255663],[32,89],[21,59],'Skywall only. ');

add([5631],0,'Grants 20–40 Rage.');
add([5633],0,'Grants 30–60 Rage.');
add([13442],20,'Grants 45–75 Rage immediately and +60 Strength.');
add([3384],180,'+25 magic resistance.');
add([9036],180,'+50 magic resistance.');
add([4623],90,'+1,000 armor against physical damage.',{armor:1000});
add([13455],120,'+2,000 armor against physical damage.',{armor:2000});

// Protection auras can break early. Frost spells 7239 and 17544 both last
// at most 120 seconds in Forever.
function shield(id,school,min,max){
 const amount=[min,max].map(n=>n.toLocaleString('en-US')).join('–');
 add([id],120,'Absorbs '+amount+' '+school+' damage until depleted.',school==='Frost'?{frost:[min,max]}:{});
}
shield(6048,'Shadow',675,1125);
shield(6049,'Fire',975,1625);
shield(6050,'Frost',1350,2250);
shield(6051,'Holy',300,500);
shield(6052,'Nature',1350,2250);
['Frost','Fire','Nature','Shadow','Holy','Arcane'].forEach((school,i)=>shield(13456+i,school,1950,3250));

function ranks(first,stat,values){
 values.forEach((v,i)=>add([first+i],30,'+'+v+' '+stat+'.'));
}
ranks(250932,'spell power',[7,11,16,23,33,47]);
ranks(250938,'attack power',[12,18,28,40,56,80]);
ranks(250944,'healing power',[13,20,31,44,62,88]);
// 1252525 launches a missile. Its cloud (1252526) sets the duration of
// 1252543. Dragonfire (1252554) also starts its periodic effect on impact.
add([250951],12,'Nature damage every second after the cloud lands.');
add([250953],8,'Fire damage on impact and every 2s afterward.');
add([9224],300,'+180 attack power against demons only. No bonus against Chillhowl.');
add([250954],300,'+105 spell damage against elementals only. No bonus against Chillhowl.');
add([250955],300,'+180 attack power against beasts, including Chillhowl.');

export function potionInfo(id){
 const row=effects.get(id);
 if(!row)return {duration:null,note:'Unknown potion effect.'};
 const info={...row};
 if(row.health)info.health=row.health.slice();
 if(row.mana)info.mana=row.mana.slice();
 if(row.frost)info.frost=row.frost.slice();
 return info;
}
