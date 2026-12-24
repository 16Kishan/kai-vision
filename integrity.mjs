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
