const paths={
 bag:'M5 7h14l2 14H3L5 7Z M8 9V6a4 4 0 0 1 8 0v3',
 grid:'M3 3h18v18H3z M3 9h18M3 15h18M10 3v18M16 3v18',
 clock:'M12 2a10 10 0 1 0 .01 0M12 6v6l4 2',
 people:'M9 12a4 4 0 1 0-.01 0M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2m0-17a4 4 0 0 1 0 8m2 3q4 1 4 6',
 realm:'M12 2a10 10 0 1 0 .01 0M2 12h20M12 2c6 6 6 14 0 20-6-6-6-14 0-20',
 shield:'M12 2 3.5 5.5V11c0 6 5 9 8.5 11 3.5-2 8.5-5 8.5-11V5.5Z M12 6v11',
 swords:'M3 3l4 1 12 12-3 3L4 7 3 3ZM21 3l-4 1-3 3 3 3 3-3 1-4ZM7 14l-3 3 3 3 3-3M20 13l-7 7M4 13l7 7M18 18l3 3M6 18l-3 3',
 hammer:'M7 4l3-2 12 12-3 3-3-1-9-9ZM12 12 4 21l-2-2 8-9',
 bolt:'M14 2 4 14h7l-1 8 10-13h-7Z',
 star:'m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z',
 moon:'M21 14A9.4 9.4 0 0 1 10 3a9.4 9.4 0 1 0 11 11Z M18 3v6M15 6h6',
 close:'M6 6l12 12M6 18 18 6',
 info:'M12 2a10 10 0 1 0 .01 0M12 11v6M12 7v.5',
 plus:'M12 5v14M5 12h14',minus:'M5 12h14',
 search:'M10 3a7 7 0 1 0 .01 0M15 15l6 6',
 tick:'m5 12 4 4L19 6',
 gear:'M3 6h3m4 0h11M3 18h10m4 0h4M3 12h9m4 0h5M10 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0m6 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0m1 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
 box:'M3 7 12 2l9 5v10l-9 5-9-5Zm0 0 9 5 9-5m-9 5v10M8 5l9 4',
 copy:'M9 9h12v12H9Zm-4 6H3V3h12v2',
 cart:'M2 3h3l3 12h11l3-9H6m3 14a1 1 0 1 0 .01 0m9 0a1 1 0 1 0 .01 0',
 link:'M10 13a5 5 0 0 0 7 .2l3-3A5 5 0 0 0 13 3l-2 2m3 6a5 5 0 0 0-7-.2l-3 3A5 5 0 0 0 11 21l2-2',
 reset:'M3 5v5h5M4 9a9 9 0 1 1 .5 8',
 coin:'M12 3a9 9 0 1 0 .01 0M12 7v10m3-8h-4a1.5 1.5 0 0 0 0 3h2a1.5 1.5 0 0 1 0 3H9',
 flask:'M9 3h6M10 3v6l-6 9q-1 3 2 3h12q3 0 2-3l-6-9V3M7 14h10',
};
export function ico(key,size=18){
 return '<svg class="ico" aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>';
}
export const discord='<svg class="ico" aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="currentColor"><path d="M20.3 4.7a19 19 0 0 0-4.9-1.5l-.6 1.3a18.3 18.3 0 0 0-5.6 0l-.7-1.3a19 19 0 0 0-4.8 1.5A20 20 0 0 0 .6 18.2a19 19 0 0 0 6 3l1.2-2-1.9-1 .5-.4q5.7 2.6 11.2 0l.5.4-1.9 1 1.2 2a19 19 0 0 0 6-3 20 20 0 0 0-3.1-13.5ZM8.3 15c-2.7 0-2.7-5 0-5s2.7 5 0 5m7.4 0c-2.7 0-2.7-5 0-5s2.7 5 0 5"/></svg>';
export function jewel(i){
 const c=['#74e3b3','#68bbff','#cd94ff'][i], d=['#175844','#2151af','#732cb5'][i],id='gem'+i;
 const shape=['M12 11 22 3 32 11 34 27 22 42 10 27Z','M22 1 37 15 34 31 22 43 10 31 7 15Z','M22 1 36 9 41 25 22 43 3 25 8 9Z'][i];
 return '<svg aria-hidden="true" class="jewel" width="36" height="40" viewBox="0 0 44 46"><defs><linearGradient id="'+id+'" x2=".65" y2="1"><stop stop-color="#e8fbff"/><stop offset=".45" stop-color="'+c+'"/><stop offset="1" stop-color="'+d+'"/></linearGradient></defs><path fill="'+d+'" stroke="'+c+'" stroke-width="1.4" d="'+shape+'"/><path d="m22 3-8 13 8 11 8-11Z" fill="url(#'+id+')"/><path d="m22 27-8-11 4 15 4 9 5-11 3-13Z" fill="'+c+'"/><path d="m14 16 8-13-10 9Z" fill="white"/><path d="m22 3 11 10-3 3Z" fill="'+c+'"/><path d="m22 27-4 4 4 9Z" fill="#fff" opacity=".7"/><path fill="#142038" d="m14 16 4 15-6-4Z" opacity=".6"/><path d="m22 27 8-11-3 13-5 11Z" opacity=".32" fill="'+d+'"/></svg>';
}
