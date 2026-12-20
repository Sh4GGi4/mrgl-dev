'use strict';
importScripts('vosk.js');
let lib, model;
async function load(url){
  const cache=self.location.protocol==='file:' ? null : await self.caches?.open('mrgl-dictation-v1').catch(()=>null);
  const known=await cache?.match(url).catch(()=>null);
  const res=known||await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer'});
  if(!res.ok)throw Error('model');
  const bytes=await res.arrayBuffer();
  const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(sha!=='961d5ff98a17f4aa6de69864d0aa71fa5bac682301d2b5d17a3f24c5c99a46d4'){
    await cache?.delete(url).catch(()=>{});
    throw Error('integrity');
  }
  if(cache&&!known)await cache.put(url,new Response(bytes)).catch(()=>{});
  lib=await LoadVosk();
  lib.SetLogLevel(-1);
  // Only install entries from the pinned archive. Never take paths from its contents.
  for(const [name,offset,size] of [["graph/phones/word_boundary.int", 381, 497],
    ["graph/Gr.fst", 973, 15032562],
    ["graph/HCLr.fst", 15033632, 6947345],
    ["graph/disambig_tid.int", 21981082, 20],
    ["am/final.mdl", 21981283, 14549370],
    ["README", 36530742, 309],
    ["conf/model.conf", 36531237, 154],
    ["conf/mfcc.conf", 36531488, 95],
    ["ivector/final.dubm", 36531775, 154161],
    ["ivector/global_cmvn.stats", 36686044, 450],
    ["ivector/final.ie", 36686593, 9504683],
    ["ivector/final.mat", 46191376, 42855],
    ["ivector/splice.conf", 46234333, 27],
    ["ivector/online_cmvn.conf", 46234467, 82]]){
    const path='/ru/'+name;
    lib.FS.mkdirTree(path.slice(0,path.lastIndexOf('/')));
    const chunk=new Blob([new Uint8Array(bytes,offset,size)]);
    const stream=chunk.stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const raw=await new Response(stream).arrayBuffer();
    lib.FS.writeFile(path,new Uint8Array(raw),{canOwn:true});
  }
  model=new lib.Model('/ru');
}
function recognize(pcm){
  const rec=new lib.Recognizer(model,16000);
  const buffer=lib._malloc(pcm.byteLength);
  try{
    lib.HEAPF32.set(pcm,buffer/4);
    rec.AcceptWaveform(buffer,pcm.length);
    return JSON.parse(rec.FinalResult()).text.trim();
  }finally{lib._free(buffer);rec.delete()}
}
self.onmessage=async({data})=>{
 try{
  if(data.url){await load(data.url);postMessage({loaded:true})}
  else postMessage({id:data.id,text:recognize(data.pcm)});
 }catch(e){postMessage({error:true})}
};
