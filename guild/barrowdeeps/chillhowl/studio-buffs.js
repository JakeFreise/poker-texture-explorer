// Bongclam can maintain one blessing per character. The two ranked
// WoWSims fields use the regular trainer rank, the other three are toggles.
export const defaultBlessings=Object.freeze(['might','might','might','might','might','wisdom','wisdom']);
const choices={
 none:{},
 might:{greaterBlessingOfMight:1},
 wisdom:{greaterBlessingOfWisdom:1},
 kings:{greaterBlessingOfKings:true},
 light:{greaterBlessingOfLight:true},
 salvation:{greaterBlessingOfSalvation:true}
};
const fields=Object.values(choices).flatMap(Object.keys);

export function cleanBlessings(value){
 if(!Array.isArray(value)||value.length!==defaultBlessings.length||
    defaultBlessings.some((_,i)=>typeof value[i]!=='string'||!Object.hasOwn(choices,value[i])))
  throw Error('Choose one valid blessing or None for each of the seven players.');
 return value.slice();
}

export function withBlessing(buffs,choice){
 const selected=choices[choice],result={...buffs};
 for(const key of fields)if(!Object.hasOwn(selected,key))delete result[key];
 return Object.assign(result,selected);
}
