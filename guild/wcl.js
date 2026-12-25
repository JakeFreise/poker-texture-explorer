// WoW Forever shares the main Warcraft Logs OAuth and GraphQL hosts.
// https://www.archon.gg/wow-forever/articles/help/api-documentation
// https://www.warcraftlogs.com/v2-api-docs/warcraft/report.doc.html
const origin='https://www.warcraftlogs.com';
const stateKey='chill.wcl.pending.v1',tokenKey='chill.wcl.access.v1';
const reportCode=/^[a-zA-Z0-9]{16}$/;
const positiveId=v=>/^[1-9]\d{0,8}$/.test(String(v));
const isChill=f=>/^chillhowl$/i.test(f?.name?.trim())&&positiveId(f.id);
const safeText=(v,n=90)=>typeof v==='string'?v.trim().slice(0,n):'';
export function parseReport(urlOrCode){
 const input=String(urlOrCode??'').trim();
 if(reportCode.test(input))return {code:input,fight:null};
 let url;
 try{url=new URL(input.includes('://')?input:'https://'+input)}catch{}
 const code=url?.pathname.match(/^\/reports\/([A-Za-z0-9]{16})\/?$/)?.[1];
 if(!code||!['https:','http:'].includes(url.protocol)||url.username||url.password||url.port||
   !/(^|\.)warcraftlogs\.com$/i.test(url.hostname))throw Error('Enter a Warcraft Logs report URL or its 16-character report code.');
 const raw=url.searchParams.get('fight')??new URLSearchParams(url.hash.slice(1)).get('fight');
 if(raw&&raw!=='last'&&!positiveId(raw))throw Error('Choose a specific fight number or remove the fight parameter.');
 return {code,fight:!raw?null:raw==='last'?'last':Number(raw)};
}
function read(key){
 try{return JSON.parse(sessionStorage.getItem(key))}catch{return null}
}
function write(key,value){
 try{sessionStorage.setItem(key,JSON.stringify(value))}
 catch{throw Error('To connect Warcraft Logs, enable session storage in this tab.')}
}
function remove(key){try{sessionStorage.removeItem(key)}catch{}}
function access(){
 const v=read(tokenKey);
 if(v?.expires>Date.now()+5000&&typeof v.token==='string'&&v.token)return v.token;
 remove(tokenKey);
 return null;
}
export function connected(){return !!access()}
export function disconnect(){remove(stateKey);remove(tokenKey)}
const base64url=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const random=()=>base64url(crypto.getRandomValues(new Uint8Array(32)));
const callback=()=>location.origin+location.pathname;
export async function connect(clientId){
 const id=String(clientId??'').trim();
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(id))throw Error('Enter the public Warcraft Logs client ID. Never enter a client secret.');
 if(!globalThis.crypto?.subtle)throw Error('Warcraft Logs sign-in requires HTTPS or localhost.');
 const state=random(),verifier=random(),redirect=callback();
 const challenge=base64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
 const params=new URLSearchParams({client_id:id,redirect_uri:redirect,response_type:'code',state,
   code_challenge_method:'S256',code_challenge:challenge});
 write(stateKey,{state,verifier,redirect,id,created:Date.now(),search:location.search,hash:location.hash});
 location.assign(origin+'/oauth/authorize?'+params);
}
async function request(path,headers,body,token){
 const control=new AbortController(),timer=setTimeout(()=>control.abort(),30000);
 let resp;
 try{
  resp=await fetch(origin+path,{method:'POST',headers,body,signal:control.signal,
   credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});
  if(resp.status===401&&token&&access()===token)disconnect();
  if(resp.status===401)throw Error('Warcraft Logs sign-in expired. Connect again.');
  if(resp.status===403)throw Error('Access denied by Warcraft Logs. Check the account and report permissions.');
  if(resp.status===429)throw Error('Warcraft Logs rate limit reached. Try again after the limit resets.');
  if(!resp.ok)throw Error(token?'Warcraft Logs request failed (HTTP '+resp.status+').':'Warcraft Logs rejected this sign-in. Check the public client and redirect URL.');
  return await resp.json();
 }catch(e){
  if(control.signal.aborted)throw Error('Warcraft Logs timed out. Try again.');
  if(!resp)throw Error('Could not reach Warcraft Logs. Check the connection or use a local combat log.');
  if(e instanceof SyntaxError)throw Error('Warcraft Logs returned an unreadable response.');
  throw e;
 }finally{clearTimeout(timer)}
}
export async function resume(){
 const query=new URLSearchParams(location.search);
 if(!query.has('code')&&!query.has('error'))return connected();
 const saved=read(stateKey);
 remove(stateKey);
 const good=saved?.state&&saved.state===query.get('state')&&saved.redirect===callback()&&
  saved.created<=Date.now()&&saved.created+600000>Date.now();
 // Remove the single-use code before doing anything that can fail.
 history.replaceState(history.state,'',callback()+(good?saved.search+saved.hash:''));
 if(!good)throw Error('Could not verify the Warcraft Logs callback. Start sign-in again in this tab.');
 if(query.has('error')||!query.get('code'))throw Error('Warcraft Logs sign-in was cancelled or declined.');
 const params=new URLSearchParams({grant_type:'authorization_code',client_id:saved.id,code_verifier:saved.verifier,
  redirect_uri:saved.redirect,code:query.get('code')});
 const token=await request('/oauth/token',{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},params);
 if(typeof token?.access_token!=='string'||!token.access_token||!(Number(token.expires_in)>0))
   throw Error('Warcraft Logs did not return a valid sign-in. Reconnect to try again.');
 write(tokenKey,{token:token.access_token,expires:Date.now()+1000*Number(token.expires_in)});
 return true;
}
async function queryReport(query,variables){
 const token=access();
 if(!token)throw Error('Connect to Warcraft Logs before loading a report.');
 const result=await request('/api/v2/user',{Authorization:'Bearer '+token,'Content-Type':'application/json',Accept:'application/json'},
  JSON.stringify({query,variables}),token);
 if(token!==access())throw Error('Warcraft Logs disconnected during import. Reconnect to try again.');
 if(result?.errors?.length)throw Error('Warcraft Logs could not read the report. '+safeText(result.errors[0]?.message,170));
 const report=result?.data?.reportData?.report;
 if(!report)throw Error('Report unavailable. Check the report code and your access to it.');
 return report;
}
const fields='id name startTime endTime kill friendlyPlayers';
const summary='query Fights($code:String!){reportData{report(code:$code){fights(translate:true){'+fields+'}}}}';
const detail='query Pull($code:String!,$fight:Int!){reportData{report(code:$code){'+
 'fights(fightIDs:[$fight],translate:true){'+fields+'} '+
 'masterData(translate:true){actors{id name type subType gameID petOwner} abilities{gameID name}}}}}';
const pageQuery=enemy=>'query Events($code:String!,$fight:Int!,$start:Float!,$end:Float!){reportData{report(code:$code){'+
 'events(fightIDs:[$fight],startTime:$start,endTime:$end,limit:10000,useActorIDs:true,useAbilityIDs:true,translate:true,'+
 (enemy?'dataType:Casts,hostilityType:Enemies':'dataType:All')+'){data nextPageTimestamp}}}}';
export async function listFights(code){
 const report=await queryReport(summary,{code:parseReport(code).code});
 if(!Array.isArray(report.fights))throw Error('No encounter list was returned for this report.');
 return report.fights.filter(isChill).sort((x,y)=>x.startTime-y.startTime);
}
async function pages(code,f,enemy,onProgress,accept){
 let start=f.startTime;
 for(let n=1;n<=120;n++){
  onProgress((enemy?'Reading boss casts':'Reading events')+' · page '+n);
  const report=await queryReport(pageQuery(enemy),{code,fight:f.id,start,end:f.endTime});
  const page=report.events;
  if(!Array.isArray(page?.data)||!('nextPageTimestamp' in page))throw Error('Warcraft Logs returned an incomplete page of events.');
  for(const e of page.data)accept(e,enemy);
  const next=page.nextPageTimestamp;
  // A filtered page can have no results and still have a continuation.
  if(next==null||next>f.endTime)return;
  if(!Number.isFinite(next)||next<=start)throw Error('Warcraft Logs repeated a page. No partial pull was imported.');
  start=next;
 }
 throw Error('Too many pages for one Chillhowl fight. Try a local combat log.');
}
const actionTypes={cast:'cast',begincast:'start',applybuff:'gain',removebuff:'loss',death:'death'};
export async function readFight(code,id,onProgress=()=>{}){
 code=parseReport(code).code;
 if(!positiveId(id))throw Error('Choose a Chillhowl fight number.');
 onProgress('Reading encounter roster…');
 const report=await queryReport(detail,{code,fight:Number(id)});
 const f=report.fights?.find(x=>x.id===Number(id)&&isChill(x));
 if(!f)throw Error('This fight is not a Chillhowl pull. Choose a fight from the list.');
 if(!Number.isFinite(f.startTime)||!Number.isFinite(f.endTime)||f.endTime<=f.startTime)
  throw Error('No complete time range is available for this fight.');
 const master=report.masterData;
 if(!Array.isArray(master?.actors)||!Array.isArray(f.friendlyPlayers))throw Error('Warcraft Logs did not return the fight’s player list.');
 const actors=new Map(master.actors.map(a=>[a.id,a]));
 const spells=new Map((master.abilities??[]).map(x=>[x.gameID,safeText(x.name,160)]));
 const roster=[],index=new Map(),bossIds=new Set();
 for(const actor of actors.values()){
  if(actor.type==='Player'||actor.type==='Pet')continue;
  if(actor.gameID===259867||/^chillhowl$/i.test(actor.name))bossIds.add(actor.id);
 }
 if(!bossIds.size)throw Error('Could not identify Chillhowl in this report’s actors.');
 for(const uid of f.friendlyPlayers){
  const actor=actors.get(uid);
  if(!actor||actor.type!=='Player'||index.has(uid))continue;
  index.set(uid,roster.length);
  roster.push({name:safeText(actor.name)||'Player '+uid,guid:'WCL-'+code+'-'+uid,className:safeText(actor.subType,40)});
 }
 if(!roster.length)throw Error('No friendly players were found in this pull.');
 const events=[],actions=[],squalls=[],swung=new Set(),bossCasts=new Set();
 let skipped=0,untimed=0;
 function accept(e,enemy){
  if(!e||e.fight!=null&&e.fight!==f.id)return;
  if(!Number.isFinite(e.timestamp)){untimed++;return}
  if(e.timestamp<f.startTime||e.timestamp>f.endTime)return;
  const t=(e.timestamp-f.startTime)/1000,source=e.sourceID,target=e.targetID;
  const srcBoss=bossIds.has(source),dstBoss=bossIds.has(target);
  const ability=e.abilityGameID??e.ability?.guid??0;
  const spell=spells.get(ability)||safeText(e.ability?.name,160)||'Spell '+ability;
  const dst=dstBoss?'Chillhowl':safeText(actors.get(target)?.name,160);
  if(enemy&&(!srcBoss||!['cast','begincast'].includes(e.type)))return;
  if(e.type==='damage'&&dstBoss&&!srcBoss){
   const i=index.get(source)??index.get(actors.get(source)?.petOwner)??-2;
   // WCL DamageEvent.amount already excludes both absorbs and overkill.
   // https://www.warcraftlogs.com/scripting-api-docs/warcraft/interfaces/RpgLogs.DamageEvent.html
   const damage=e.effectiveDamage??e.amount;
   if(!Number.isFinite(damage)||damage<0){skipped++;return}
   if(damage>0)events.push({t,i,damage});
   if(index.has(source)&&!swung.has(i)&&(ability===1||/^melee$/i.test(spell))){
    swung.add(i);actions.push({t,i,type:'melee',name:'Melee',id:0,target:'Chillhowl'});
   }
   return;
  }
  const type=actionTypes[e.type];
  if(typeof type!=='string')return;
  const recipient=type==='gain'||type==='loss'||type==='death';
  const who=recipient?target:source;
  const i=bossIds.has(who)?-1:index.get(who);
  if(i==null)return;
  if(srcBoss&&!recipient){
   const key=[e.timestamp,e.type,ability,target].join('|');
   if(bossCasts.has(key))return;
   bossCasts.add(key);
  }
  actions.push({t,i,type,name:type==='death'?'Death':spell,id:ability,target:dst});
 }
 await pages(code,f,false,onProgress,accept);
 // Some report views omit hostile casts. Request them explicitly if absent.
 if(!bossCasts.size)await pages(code,f,true,onProgress,accept);
 actions.sort((x,y)=>x.t-y.t);
 for(const a of actions)if(a.i===-1&&(a.type==='cast'||a.type==='start')&&
    (a.id===1302882||/\bsquall\b/i.test(a.name))&&(!squalls.length||a.t-squalls.at(-1)>20))squalls.push(a.t);
 return {start:'WCL '+code+' · #'+f.id,duration:(f.endTime-f.startTime)/1000,kill:f.kill===true,ended:true,confirmedEnd:true,
    roster,events,actions,squalls,untimed,skipped};
}
