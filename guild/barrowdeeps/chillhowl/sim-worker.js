// The local Go runtime binds to globalThis inside this module worker only.
import './wow/wasm_exec.js';
import {buildDatabase} from './db.js?v=1';
import {runOne} from './sim-input.js?v=21';

async function read(name){
 const res=await fetch(new URL('./wow/'+name,import.meta.url),{credentials:'omit'});
 if(!res.ok)throw Error('WoWSims assets failed to load. Try again.');
 const raw=new Uint8Array(await res.arrayBuffer());
 if(raw[0]!==31||raw[1]!==139)return raw; // CDN already decompressed it
 return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
async function load(){
 const go=new Go();
 const [source,db]=await Promise.all([read('engine-68bc0878.gz'),read('items-052e1a55.gz').then(bytes=>JSON.parse(new TextDecoder().decode(bytes)))]);
 const {instance}=await WebAssembly.instantiate(source,go.importObject);
 await new Promise((resolve,reject)=>{
  self.wasmready=resolve;
  go.run(instance).then(()=>self.postMessage({fatal:'WoWSims stopped. Retry the simulation.'}),reject);
 });
 self.postMessage({items:db.items.map(({id,name,type,phase})=>[id,name,type,phase])});
 return db;
}
const boot=load().catch(e=>{self.postMessage({fatal:'Could not start WoWSims. '+e.message});return null});
self.onmessage=async({data:{job,id}})=>{
 const db=await boot;
 if(!db)return;
 try{self.postMessage({id,result:runOne(db,job,buildDatabase,self.raidSimJson)})}
 catch(e){self.postMessage({id,result:{error:e.message||'Simulation failed.'}})}
};
