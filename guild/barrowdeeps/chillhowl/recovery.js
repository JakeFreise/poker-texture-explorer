// Keep the item codes stable for stored picks and old links.
const warrior=[2,3],mana=[0,1,2,3];
export const recoveryChoices=i=>i>=0&&i<3?warrior:mana;
export function recoveryFor(i,value){
 const valid=recoveryChoices(i);
 return valid.includes(value)?value:valid[0];
}
