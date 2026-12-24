import test from "node:test";
import assert from "node:assert/strict";
import {loadLibrary,missCount,recordMiss} from "./integrity.mjs";
import {quizQuestions,index,deck,summarize} from "./engine.mjs";
const sample={name:"Sample",subject:"CSE",pages:["A process is a running program."]};
test("old document lacking progress maps loads without loss",()=>{
 const raw=JSON.stringify([sample]),result=loadLibrary(raw,sample);
 assert.equal(result.recovery,null);
 assert.deepEqual(result.docs,[{...sample,history:[],due:{},misses:{}}]);
});
test("unrecognized raw data is preserved for recovery",()=>{
 for(const raw of ["{bad","[]",JSON.stringify([{...sample,pages:[null]}])]){
  const result=loadLibrary(raw,sample);assert.equal(result.recovery,raw);assert.deepEqual(result.docs,[sample]);
 }
});
test("arbitrary term names are own numeric counters, not prototype properties",()=>{
 const misses={};
 assert.equal(missCount(misses,"constructor"),0);
 recordMiss(misses,"constructor");recordMiss(misses,"__proto__");recordMiss(misses,"__proto__");
 assert.equal(misses.constructor,1);assert.equal(misses.__proto__,2);
 assert.equal(Object.getPrototypeOf(misses),Object.prototype);
 assert.equal(JSON.parse(JSON.stringify(misses)).__proto__,2);
});
test("large decks generate unique grounded questions",()=>{
 const cards=Array.from({length:3000},(_,i)=>({term:"Term "+i,question:"_____ defines concept "+i,text:"Term "+i+" defines concept "+i,page:1}));
 const result=quizQuestions([...cards,...cards],{},"mixed",20,()=>.37);
 assert.equal(result.length,20);
 assert.equal(new Set(result.map(q=>q.term)).size,20);
 for(const q of result){assert.equal(new Set(q.options).size,q.options.length);assert.ok(q.options.includes(q.answer))}
});
test("duplicate source sentences do not cause repeated summary selection",()=>{
 const rows=index([Array(1500).fill("Paging is a memory management technique.").join(" ")]);
 assert.equal(summarize(rows,5).length,1);
});
