import {validate} from "./backup.mjs";
// Missing progress maps are accepted from older, not-yet-opened documents.
export function loadLibrary(raw,fallback){
  if(raw===null||raw===undefined)return {docs:[structuredClone(fallback)],recovery:null};
  try{
    const value=JSON.parse(raw);
    if(!Array.isArray(value)||!value.length)throw Error("Invalid library");
    const docs=value.map(d=>({...d,history:d.history??[],due:d.due??{},misses:d.misses??{}}));
    validate({format:1,name:"Local library",docs});
    return {docs,recovery:null};
  }catch{
    // Never replace unrecognized data automatically. The original raw value
    // remains available for the user to recover or deliberately restore.
    return {docs:[structuredClone(fallback)],recovery:raw};
  }
}
export function missCount(misses,term){
  const count=Object.hasOwn(misses??{},term)?misses[term]:0;
  return Number.isSafeInteger(count)&&count>=0?count:0;
}
export function recordMiss(misses,term){
  Object.defineProperty(misses,term,{value:Math.min(Number.MAX_SAFE_INTEGER,missCount(misses,term)+1),enumerable:true,configurable:true,writable:true});
}

// Keep lifetime misses intact. Each correct answer resets only the revision queue.
export function topicNeed(doc,term){
  const state=Object.hasOwn(doc.topicProgress??{},term)?doc.topicProgress[term]:null;
  return Math.max(0,missCount(doc.misses,term)-(state?.cleared??0))+(state?.skipped?1:0);
}
export function activeTopics(doc){
  const terms=new Set([...Object.keys(doc.misses??{}),...Object.keys(doc.topicProgress??{})]);
  const entries=[];
  for(const term of terms){
    const count=topicNeed(doc,term);
    if(count>0)entries.push([term,count]);
  }
  return Object.fromEntries(entries);
}
export function recordTopic(doc,term,answer,correct){
  const skipped=answer==null;
  const solved=answer===correct;
  const before=topicNeed(doc,term);
  if(solved&&!before)return false;
  if(!solved&&!skipped)recordMiss(doc.misses??={},term);
  const states=doc.topicProgress??={};
  const old=Object.hasOwn(states,term)?states[term]:null;
  const cleared=solved?missCount(doc.misses,term):old?.cleared??0;
  if(!cleared&&!skipped)delete states[term];
  else Object.defineProperty(states,term,{value:{cleared,skipped},enumerable:true,writable:true,configurable:true});
  return solved&&before>0;
}
