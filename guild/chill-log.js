// Incremental WoWCombatLog.txt reader. A reader owns one forward-only file stream.
// Offsets include the event name at field 0. Advanced stat blocks vary by build.
// https://wowcoach.gg/docs/combat-log/damage-and-healing
// https://github.com/magey/classic-warrior/wiki/Combat-log-format
const roster = new Map([
  'Jake Troll','Theythem Warrior','Uglyalpaca Jingbing','Bong Clam',
  'Ruths Hoop','Tabi Daheala','Puff Ins'
].map((name,i)=>[name.replaceAll(' ','').toLowerCase(),i]));

function player(name=''){
  const value=name.toLowerCase().replace(/\s/g,'');
  // Match the whole forename + surname, with or without a realm suffix.
  const base=value.replace(/-[^-]+$/,'');
  return roster.get(value.replaceAll('-','')) ?? roster.get(base.replaceAll('-','')) ?? 7;
}

function boss(name,guid=''){
  return /^chillhowl$/i.test(name)||/^Creature-(?:\d+-){4}259867-/i.test(guid);
}

// Handle commas inside quoted names as well as embedded quotes.
function fields(line){
  const row=[];
  let cell='',quoted=false;
  for(let j=0;j<line.length;j++){
    const c=line[j];
    if(c==='"'){
      if(quoted&&line[j+1]==='"'){cell+='"';j++}
      else quoted=!quoted;
    }else if(c===','&&!quoted){row.push(cell.trim());cell=''}
    else cell+=c;
  }
  if(quoted)return [];
  row.push(cell.trim());
  while(row.length&&!row.at(-1))row.pop();
  return row;
}

// SWING_DAMAGE_LANDED duplicates SWING_DAMAGE. Never sum support mirrors,
// damage splits, absorb messages, or successful casts as additional hits.
const damageTypes=new Set(['SWING_DAMAGE','RANGE_DAMAGE','SPELL_DAMAGE',
  'SPELL_PERIODIC_DAMAGE','SPELL_BUILDING_DAMAGE','DAMAGE_SHIELD']);
function damageOf(row){
  const prefix=row[0]==='SWING_DAMAGE'?9:12;
  let end=row.length;
  if(/^(?:ST|AOE)$/i.test(row[end-1]))end--;
  // Current WoW writes amount, raw amount, overkill, school, mitigation
  // and three flags, with an optional off-hand flag. Work from the tail.
  const width=end-prefix;
  for(const n of [10,11,9]){
    const j=end-n;
    if(j!==prefix&&(j-prefix<15||j-prefix>21))continue;
    if(n>=10&&!/^(?:nil|\d+)$/.test(row[j+1]))continue;
    const first=row[j],over=row[j+(n===9?1:2)],school=+row[j+(n===9?2:3)];
    if(!/^\d+$/.test(first)||!Number.isSafeInteger(+first)||!Number.isInteger(school)||school<1||school>127)continue;
    if(!/^(?:nil|-1|\d+)$/.test(over)||+over>+first)continue;
    return +first-(+over>0?+over:0);
  }
  // A shortened normal line without trailing flags may still carry amount,
  // raw amount and overkill. Reject incomplete advanced snapshots.
  if(width>=1&&width<9&&/^\d+$/.test(row[prefix])&&Number.isSafeInteger(+row[prefix])){
    const over=+row[prefix+2];
    return Math.max(0,+row[prefix]-(over>0?over:0));
  }
  return null;
}

const stamp=/^\s*(?:(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s+)?(\d{1,2}):(\d\d):(\d\d)(?:\.(\d{1,3}))?(?:[+-]?\d{1,2}(?::?\d\d)?)?\s+/;
const day=86400000;
const relevant=/chillhowl|259867-|^\s*(?:ENCOUNTER|COMBAT_LOG_VERSION)|(?:^|\s)(?:ENCOUNTER_(?:START|END)|SPELL_SUMMON|COMBAT_LOG_VERSION),/i;
const maxLine=65536;

export function createLogReader(){
  const pulls=[],summons=new Map();
  let active=null,baseMs=0,lastBoss=0,clock=null,cycle=0,prevMonth=null;
  let tail='',discard=false;

  function timeOf(m){
    const month=+m[1],date=+m[2],h=+m[4],min=+m[5],s=+m[6];
    if(h>23||min>59||s>59||month>12||date>31)return null;
    let days=clock===null?0:Math.floor(clock/day)*day;
    if(month&&date){
      if(!m[3]&&prevMonth===12&&month===1)cycle++;
      prevMonth=month;
      const y=m[3]?(m[3].length===2?2000:0)+Number(m[3]):2000+cycle;
      days=Date.UTC(y,month-1,date);
    }
    let ms=days+(h*3600+min*60+s)*1000+Number((m[7]||'').padEnd(3,'0'));
    if(!month&&clock!==null&&ms<clock-day/2)ms+=day;
    return ms;
  }

  function open(ms,label,inferred){
    if(active)active.ended=true;
    active={start:label,duration:0,ended:false,kill:false,events:[],squalls:[],inferred,untimed:0,skipped:0};
    baseMs=lastBoss=ms;
    pulls.push(active);
  }
  function end(ms,kill){
    if(!active)return;
    active.duration=Math.max(active.duration,(ms-baseMs)/1000);
    active.ended=true;
    active.kill=kill;
    active=null;
  }

  function line(raw){
    if(raw.length>maxLine||!relevant.test(raw))return;
    const m=stamp.exec(raw);
    const ms=m?timeOf(m):clock;
    if(m&&ms===null)return;
    const row=fields(m?raw.slice(m[0].length):raw.trimStart());
    const type=row[0];
    if(!type)return;
    if(type==='COMBAT_LOG_VERSION'){
      end(lastBoss,false);summons.clear();clock=ms;return;
    }
    if(m)clock=ms;
    if(type==='ENCOUNTER_START'){
      end(lastBoss,false);
      if(boss(row[2]))open(ms,m?.[0].trim()||'Time unknown',false);
      return;
    }
    if(type==='ENCOUNTER_END'){
      if(boss(row[2]))end(ms??lastBoss,row[5]==='1');
      return;
    }
    if(type==='SPELL_SUMMON'){
      const i=player(row[2]);
      if(i!==7&&row[5])summons.set(row[5],i);
      return;
    }
    const source=boss(row[2],row[1]),target=boss(row[6],row[5]);
    if(!source&&!target)return;
    const hit=damageTypes.has(type);
    const squall=source&&/^(?:SPELL_CAST_START|SPELL_CAST_SUCCESS|SPELL_AURA_APPLIED)$/.test(type)
      &&(row[9]==='1302882'||/\bsquall\b/i.test(row[10]));
    if(active?.inferred&&ms!==null&&lastBoss!==null&&ms-lastBoss>30000)end(lastBoss,false);
    if(!active){
      if(!hit&&!squall&&!/^(?:SWING|SPELL|RANGE)_MISSED$/.test(type))return;
      open(ms,m?.[0].trim()||'Time unknown',true);
    }
    if(!m)active.untimed++;
    if(baseMs===null&&ms!==null)baseMs=ms;
    const t=Math.max(0,(ms-baseMs)/1000);
    if(ms!==null)lastBoss=Math.max(ms,lastBoss??ms);
    active.duration=Math.max(active.duration,t);
    if(target&&type==='UNIT_DIED'){end(ms,true);return}
    if(squall&&(!active.squalls.length||t-active.squalls.at(-1)>20))active.squalls.push(t);
    if(!target||!hit||source)return;
    const damage=damageOf(row);
    if(damage===null){active.skipped++;return}
    if(damage>0){
      const i=summons.get(row[1])??player(row[2]);
      active.events.push({t,i,damage});
    }
  }

  // Split on newlines only after the caller's streaming UTF-8 decoder.
  // Bound memory even for an invalid file with a very long unterminated line.
  function push(text){
    let p=0,j;
    while((j=text.indexOf('\n',p))!==-1){
      if(!discard&&tail.length+j-p<=maxLine)line(tail+text.slice(p,j));
      tail='';discard=false;p=j+1;
    }
    if(tail.length+text.length-p>maxLine){discard=true;tail=''}
    if(!discard)tail+=text.slice(p);
    return pulls;
  }
  function finish(){
    if(tail&&!discard)line(tail);
    tail='';discard=false;
    return pulls;
  }
  return {push,finish,pulls};
}
