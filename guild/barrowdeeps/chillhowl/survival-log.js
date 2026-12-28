// Incoming damage only. Keep combatant IDs within a single encounter and
// discard unclosed pulls. No combat log or identifying details leave the page.
const day = 86_400_000;
const maxLine = 65_536;
const player = /^Player-[\w-]{1,100}$/i;
const chillhowl = /^Creature-(?:\d+-){4}259867-/i;
const stamp = /^\s*(?:(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?)\s+)?(\d{1,2}):(\d\d):(\d\d)(?:\.(\d{1,3}))?(?:[+-]?\d{1,2}(?::?\d\d)?)?\s+/;
const relevant = /(?:^|\s)(?:ENCOUNTER_START|ENCOUNTER_END|COMBAT_LOG_VERSION|SWING_DAMAGE|SPELL_(?:DAMAGE|PERIODIC_DAMAGE|AURA_APPLIED|AURA_REFRESH|AURA_REMOVED|CAST_SUCCESS)),/;

// Names can contain commas or escaped quotes. Only inspect the next complete
// field, so an unmatched quote cannot move a damage value to another column.
function fields(line) {
  const cell = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(?:,|$)/y;
  const row = [];
  while (cell.lastIndex < line.length) {
    const found = cell.exec(line);
    if (!found) return [];
    row.push((found[1] ?? found[2]).trim());
  }
  return row;
}

// Damage suffixes use amount, [raw], overkill, school, resisted, blocked,
// absorbed, crit, glancing, crushing, [off-hand], [ST/AOE]. Advanced logging
// inserts a variable stat block before the suffix, as in chill-log.js.
// https://wowcoach.gg/docs/combat-log/damage-and-healing
function magnitude(row, melee) {
  const prefix = melee ? 9 : 12;
  const end = row.length - (/^(?:ST|AOE)$/i.test(row.at(-1)) ? 1 : 0);
  for (const raw of [1,0]) for (const offhand of [0,1]) {
    const i = end - 9 - raw - offhand;
    const stats = i - prefix;
    if (stats !== 0 && (stats < 15 || stats > 21)) continue;
    const over = i + 1 + raw;
    if (!/^\d+$/.test(row[i]) || (raw && !/^(?:nil|\d+)$/.test(row[i+1]))) continue;
    if (!/^(?:nil|-1|\d+)$/.test(row[over]) || +row[over] > +row[i]) continue;
    if (+row[over+1] !== (melee ? 1 : 16)) continue;
    if (!row.slice(over+2,over+5).every(v => /^(?:nil|\d+)$/.test(v))) continue;
    if (!row.slice(over+5,end).every(v => /^(?:nil|0|1)$/.test(v))) continue;
    // Keep killing-blow excess: the modeled target will have its own HP.
    // Restore the in-row absorb exactly once. Never add SPELL_ABSORBED,
    // blocked or resisted amounts, or the pre-mitigation raw damage field.
    const amount = +row[i] + (row[over+4] === 'nil' ? 0 : +row[over+4]);
    return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
  }
  return null;
}

function reader() {
  const result = {pulls:0, melee:[], slam:[], blizzard:[]};
  const complete = new Set();
  let pull;
  function line(text) {
    if (!pull && !text.includes('ENCOUNTER_START,')) return;
    if (!relevant.test(text)) return;
    const m = stamp.exec(text);
    if (!m || +m[2] > 23 || +m[3] > 59 || +m[4] > 59) {
      if (/ENCOUNTER_(?:START|END),|COMBAT_LOG_VERSION,/.test(text)) pull = null;
      return;
    }
    const row = fields(text.slice(m[0].length).trimEnd());
    const type = row[0];
    const ms = ((+m[2]*60 + +m[3])*60 + +m[4])*1000 + +(m[5] ?? '').padEnd(3,'0');
    if (type === 'COMBAT_LOG_VERSION') { pull = null; return }
    if (type === 'ENCOUNTER_START') {
      pull = /^Chillhowl$/i.test(row[2]) && /^\d+$/.test(row[1]) ? {
        id:row[1], start:ms, stamp:m[0].trim(), walls:new Map(), seen:new Set(),
        melee:[], slam:[], blizzard:[]
      } : null;
      return;
    }
    if (!pull) return;
    const t = ms - pull.start + (ms < pull.start - day/2 ? day : 0);
    if (type === 'ENCOUNTER_END') {
      const key = pull.stamp + '/' + m[0].trim();
      if (pull.id === row[1] && /^Chillhowl$/i.test(row[2]) && /^[01]$/.test(row[5]) &&
          t >= 0 && pull.seen.size && !complete.has(key)) {
        for (const kind of ['melee','slam','blizzard']) {
          for (const hit of pull[kind]) result[kind].push(hit);
        }
        result.pulls++;
        complete.add(key);
      }
      pull = null;
      return;
    }
    if (t < 0) return;
    const target = row[5];
    if (type?.startsWith('SPELL_AURA_') || type === 'SPELL_CAST_SUCCESS') {
      if (row[9] !== '871' && !/^Shield Wall$/i.test(row[10])) return;
      const who = type === 'SPELL_CAST_SUCCESS' ? row[1] : target;
      if (player.test(who)) {
        if (type === 'SPELL_AURA_REMOVED') pull.walls.delete(who);
        else pull.walls.set(who, t + 12000);
      }
      return;
    }
    if (type !== 'SWING_DAMAGE' && type !== 'SPELL_DAMAGE' && type !== 'SPELL_PERIODIC_DAMAGE') return;
    if (!player.test(target) || t < pull.walls.get(target)) return;
    if (!chillhowl.test(row[1]) && !(/^Creature-/i.test(row[1]) && /^Chillhowl$/i.test(row[2]))) return;
    const kind = type === 'SWING_DAMAGE' ? 'melee' :
      row[9] === '1302623' ? 'slam' : row[9] === '1311628' ? 'blizzard' : null;
    if (!kind) return;
    const hit = magnitude(row, kind === 'melee');
    const key = [t,target,kind,hit].join('/');
    if (hit == null || pull.seen.has(key)) return;
    pull.seen.add(key);
    pull[kind].push(hit);
  }
  return {line, result};
}

export async function readSurvivalLog(file) {
  const stream = file.stream().getReader(), decoder = new TextDecoder();
  const {line,result} = reader();
  let tail = '', oversized = false;
  try {
    for (;;) {
      const {done,value} = await stream.read();
      const text = decoder.decode(value, {stream:!done});
      let start = 0, end;
      while ((end = text.indexOf('\n',start)) !== -1) {
        if (!oversized && tail.length + end - start <= maxLine) line(tail + text.slice(start,end));
        start = end + 1;
        tail = '';
        oversized = false;
      }
      if (tail.length + text.length - start > maxLine) { oversized = true; tail = '' }
      if (!oversized) tail += text.slice(start);
      if (done) break;
    }
    if (tail && !oversized) line(tail);
  } finally {
    stream.releaseLock();
  }
  if (!result.pulls) throw Error('No usable incoming hits in completed Chillhowl encounters. Choose a WoWCombatLog.txt with encounter start and end markers.');
  return result;
}
