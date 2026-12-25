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
const actionRow=/(?:^|\s)(?:SPELL_CAST_(?:START|SUCCESS)|SPELL_AURA_(?:APPLIED|REMOVED)|UNIT_DIED),/;
const maxActions=24000;
const maxLine=65536;

// The regular reader retains the fixed seven-player plan and its "other" slot.
// In discovery mode indices belong to one pull. A GUID can acquire a display
// name later in the stream without moving its lane or rewriting prior events.
const playerGuid=guid=>/^Player-[\w-]{1,100}$/i.test(guid);
export function createLogReader({discover=false}={}){
  const pulls=[],summons=new Map();
  const indices=new Map(),queued=[],recentInfo=new Map();
  const unknown=discover?-2:7;
  let active=null,baseMs=0,lastBoss=0,clock=null,cycle=0,prevMonth=null;
  let tail='',discard=false;
  const meleeSeen=new Set(), sameTime=new Set(), pending=[];
  let actionTime=null;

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
    active={start:label,duration:0,ended:false,kill:false,events:[],squalls:[],actions:[],inferred,untimed:0,skipped:0};
    if(discover){
      active.roster=[];
      indices.clear();queued.length=0;
      for(const [guid,time] of recentInfo)if(ms!=null&&ms>=time&&ms-time<=5000)register(guid);
      recentInfo.clear();
    }
    meleeSeen.clear();sameTime.clear();pending.length=0;actionTime=null;
    baseMs=lastBoss=ms;
    pulls.push(active);
  }
  function end(ms,kill){
    if(!active)return;
    flushActions(ms);
    active.duration=Math.max(active.duration,(ms-baseMs)/1000);
    active.ended=true;
    active.kill=kill;
    active=null;
  }

  function register(guid,name){
    if(!playerGuid(guid))return unknown;
    const text=name&&name!=='nil'?name.slice(0,160):'';
    let i=indices.get(guid);
    if(i===undefined){
      if(active.roster.length>=128){active.rosterTruncated=true;return unknown}
      i=active.roster.push({name:text||guid,guid})-1;
      indices.set(guid,i);
    }else if(text&&active.roster[i].name===guid)active.roster[i].name=text;
    return i;
  }
  function actors(row){
    register(row[1],row[2]);register(row[5],row[6]);
  }
  function index(row,col){
    if(!discover)return player(row[col+1]);
    const guid=row[col],owner=summons.get(guid);
    return owner?register(owner.guid,owner.name):register(guid,row[col+1]);
  }

  // Without encounter markers, a non-boss cast after a wipe can look like a
  // raid event. Only commit it once a boss event brackets it on the right.
  function flushActions(ms){
    if(discover){
      // Don't introduce players from trash or the next group after a wipe.
      for(const {row,t} of queued)if(t<=(ms-baseMs)/1000){
        actors(row);capture(row,t,true,false,false);
      }
      queued.length=0;
    }
    for(const event of pending)if(event.t<=(ms-baseMs)/1000)active.actions.push(event);
    pending.length=0;
  }
  function capture(row,t,onBoss,source,target){
    const code=row[0],dest=row[6]&&row[6]!=='nil'?row[6].slice(0,160):'';
    let i,type,name,id=0;
    if(code==='SPELL_CAST_SUCCESS'||code==='SPELL_CAST_START'){
      i=source?-1:index(row,1);
      type=code==='SPELL_CAST_START'?'start':'cast';
    }else if(code==='SPELL_AURA_APPLIED'||code==='SPELL_AURA_REMOVED'){
      if(row[12]==='DEBUFF'||target)return;
      i=index(row,5);type=code==='SPELL_AURA_APPLIED'?'gain':'loss';
    }else if(code==='UNIT_DIED'){
      if(!target&&!playerGuid(row[5]))return;
      i=target?-1:index(row,5);type='death';name='Death';
    }else if(target&&(code==='SWING_DAMAGE'||code==='SWING_MISSED')){
      i=index(row,1);type='melee';name='Melee';
      if(meleeSeen.has(i))return;
      meleeSeen.add(i);
    }else return;
    if(i===unknown&&(!discover||(!source&&!target)))return;
    if(!name){
      if(!row[10]||row[10]==='nil')return;
      name=row[10].slice(0,160);
      if(/^\d{1,10}$/.test(row[9]))id=+row[9];
    }
    if(active.actions.length+pending.length>=maxActions){
      active.actionsTruncated=true;return;
    }
    // Keep cast start, success and aura distinct even at the same instant.
    if(actionTime!==t){sameTime.clear();actionTime=t}
    const key=JSON.stringify([i,type,id,name,dest]);
    if(sameTime.has(key))return;
    sameTime.add(key);
    const event={t,i,type,name,id,target:dest};
    if(!onBoss&&active.inferred)pending.push(event);
    else{
      active.actions.push(event);
      active.duration=Math.max(active.duration,t);
    }
  }

  function line(raw){
    if(raw.length>maxLine||(!relevant.test(raw)&&!(active&&actionRow.test(raw))&&
      !(discover&&(raw.includes('COMBATANT_INFO,')||active&&raw.includes('Player-')))))return;
    const m=stamp.exec(raw);
    const ms=m?timeOf(m):clock;
    if(m&&ms===null)return;
    const row=fields(m?raw.slice(m[0].length):raw.trimStart());
    const type=row[0];
    if(!type)return;
    if(type==='COMBAT_LOG_VERSION'){
      end(lastBoss,false);summons.clear();recentInfo.clear();clock=ms;return;
    }
    if(m)clock=ms;
    if(type==='ENCOUNTER_START'){
      end(lastBoss,false);
      if(boss(row[2]))open(ms,m?.[0].trim()||'Time unknown',!m);
      else recentInfo.clear();
      return;
    }
    if(type==='ENCOUNTER_END'){
      if(active&&boss(row[2])){active.confirmedEnd=!!m;end(ms??lastBoss,row[5]==='1')}
      recentInfo.clear();
      return;
    }
    if(discover&&type==='COMBATANT_INFO'){
      if(active&&!active.inferred)register(row[1]);
      else if(playerGuid(row[1])&&m&&recentInfo.size<128)recentInfo.set(row[1],ms);
      return;
    }
    if(type==='SPELL_SUMMON'){
      if(discover){
        const owner=playerGuid(row[1])?{guid:row[1],name:row[2]}:summons.get(row[1]);
        if(owner&&row[5])summons.set(row[5],owner);
        if(active&&!active.inferred)actors(row);
        return;
      }
      const i=player(row[2]);
      if(i!==7&&row[5])summons.set(row[5],i);
      return;
    }
    const source=boss(row[2],row[1]),target=boss(row[6],row[5]);
    if(active?.inferred&&ms!==null&&lastBoss!==null&&ms-lastBoss>30000)end(lastBoss,false);
    if(!source&&!target){
      if(active&&discover){
        if(active.inferred){
          if(m&&baseMs!==null&&queued.length<maxActions)
            queued.push({row:row.slice(0,13),t:Math.max(0,(ms-baseMs)/1000)});
          return;
        }
        actors(row);
      }
      if(active&&m&&baseMs!==null)capture(row,Math.max(0,(ms-baseMs)/1000),false,false,false);
      return;
    }
    const hit=damageTypes.has(type);
    const squall=source&&/^(?:SPELL_CAST_START|SPELL_CAST_SUCCESS|SPELL_AURA_APPLIED)$/.test(type)
      &&(row[9]==='1302882'||/\bsquall\b/i.test(row[10]));
    if(!active){
      const opener=type==='SPELL_CAST_SUCCESS'&&target&&(discover?playerGuid(row[1]):player(row[2])!==7);
      if(!opener&&!hit&&!squall&&!/^(?:SWING|SPELL|RANGE)_MISSED$/.test(type))return;
      open(ms,m?.[0].trim()||'Time unknown',true);
    }
    if(!m)active.untimed++;
    if(baseMs===null&&ms!==null)baseMs=ms;
    const t=Math.max(0,(ms-baseMs)/1000);
    if(ms!==null)lastBoss=Math.max(ms,lastBoss??ms);
    active.duration=Math.max(active.duration,t);
    flushActions(ms);
    if(discover)actors(row);
    if(m)capture(row,t,true,source,target);
    if(target&&type==='UNIT_DIED'){end(ms,true);return}
    if(squall&&(!active.squalls.length||t-active.squalls.at(-1)>20))active.squalls.push(t);
    if(!target||!hit||source)return;
    const damage=damageOf(row);
    if(damage===null){active.skipped++;return}
    if(damage>0){
      const i=discover?index(row,1):summons.get(row[1])??player(row[2]);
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
