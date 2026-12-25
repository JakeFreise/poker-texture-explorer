// Keep the roster aliases stable. Only confirmed links belong here.
const characters = {
  Jaketroll: 'Jake troll',
  Theythem: 'Theythem Warrior',
  Alpaca: 'Uglyalpaca Jingbing',
  Bongclam: 'Bong Clam',
  Ruth: 'Ruths Hoop',
  Tabbi: 'Tabi Daheala',
  Ronnie: 'Puff Ins',
};
const checks = {
  Jaketroll: 'Check your shield, health, armor and frost resistance in the tank set.',
  Theythem: 'Check both Fury weapons and pack a one-hander and shield for Squall 2.',
  Alpaca: 'Check both weapons and enchants. Confirm the off-hand before buying a second stone.',
  Bongclam: 'Check your DPS weapon and pack a one-hander and shield for the 20% handoff.',
  Ruth: 'Check your weapon, imbue and mana for totem refreshes.',
  Tabbi: 'Select Shadow and equip raid trinkets. Check shadow damage, spell hit and mana.',
  Ronnie: 'Switch to Holy and equip the healing set. Check mana and healing power.'
};

export function armoryFor(alias) {
  const character = Object.hasOwn(characters, alias) && characters[alias];
  return {
    name: character ? character.replace(/(^| )\p{L}/gu, part => part.toUpperCase()) : null,
    url: character ? 'https://classic-armory.org/character/us/forever/pvp/'+encodeURIComponent(character)
                   : 'https://worldofwarcraft.blizzard.com/en-us/forever/us/armory/character?q='+encodeURIComponent(alias),
    check: checks[alias]
  };
}

// Weapon choices come from the current plan, including custom swaps and empty slots.
export function weaponPlan(rows) {
  return rows.filter(s=>[18262,20747,20750].includes(s.key)).map(({title,r,key})=>{
    const slot=title.startsWith('Tank ')?'Tank':title.startsWith('DPS ')?'DPS':key===18262?'Stone':'Oil';
    return {slot,key,item:r ? r.q+'× '+r.name.replace(/ \(charge\)$/,'') : 'Open slot'};
  });
}
