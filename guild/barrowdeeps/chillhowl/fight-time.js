// Keep the full keyboard on mobile. Numeric keyboards often hide ":" and "−".
export const timeInput='type="text" autocomplete="off" spellcheck="false"';

// Plans store seconds. Apply the sign to the entire clock so -0:30 stays
// before pull. Only Ronnie's direct heals and rotation use fractional seconds.
export function parseTime(value,{fractional=false}={}){
 if(typeof value!=='string'&&typeof value!=='number')return null;
 const text=String(value).trim().replace(/^−/,'-');
 if(fractional&&/^[+-]?\.\d+$/.test(text))return Number(text);
 const match=/^([+-]?)(\d+)(?::([0-5]\d))?(\.\d+)?$/.exec(text);
 if(!match)return null;
 const [,sign,whole,seconds,fraction]=match;
 if(fraction&&!fractional)return null;
 const t=seconds==null?Number(whole):Number(whole)*60+Number(seconds);
 if(!Number.isSafeInteger(t))return null;
 const n=t+Number(fraction??0);
 return n&&sign==='-'?-n:n;
}
