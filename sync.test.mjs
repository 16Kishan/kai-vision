import {test} from "node:test";
import assert from "node:assert/strict";
import {syncOnce, syncDecision, digest, parseSync, snapshotFits} from "./sync.mjs";
test("revision decisions never silently replace remote changes or deletion",()=>{
  const state={revision:"r1",digest:"a"};
  assert.equal(syncDecision(state,"a","r1"),"current");
  assert.equal(syncDecision(state,"b","r1"),"push");
  assert.equal(syncDecision(state,"a","r2"),"pull");
  assert.equal(syncDecision(state,"b","r2"),"conflict");
  assert.equal(syncDecision(state,"a",null),"deleted");
  assert.equal(syncDecision(state,"b",null),"deleted");
});
test("sync uploads only owner-bound dirty snapshot with baseline revision",async()=>{
  const state={owner:"A",revision:"r1",digest:await digest({notes:"old"})};
  const latest={notes:"new"};let writes=0,next;
  const result=await syncOnce({state,snapshot:()=>latest,getSession:async()=>({user:{id:"A"}}),getRemote:async()=>({revision:"r1"}),stillEnabled:()=>true,
    put:async(owner,rev,data)=>{writes++;assert.equal(owner,"A");assert.equal(rev,"r1");assert.deepEqual(data,latest);return {revision:"r2"};},setBaseline:s=>next=s});
  assert.equal(result,"current");assert.equal(writes,1);
  assert.deepEqual(next,{owner:"A",revision:"r2",digest:await digest(latest)});
});
test("account change, disable, deletion, and divergence do not write",async()=>{
  const old={notes:"old"},state={owner:"A",revision:"r1",digest:await digest(old)};
  for(const [owner,rev,data,enabled,expected] of [
    ["B","r1",old,true,"account"],["A","r1",old,false,"disabled"],
    ["A",null,old,true,"deleted"],["A","r2",old,true,"pull"],
    ["A","r2",{notes:"new"},true,"conflict"],["A","r1",old,true,"current"]
  ]) {
    assert.equal(await syncOnce({state,snapshot:()=>data,getSession:async()=>({user:{id:owner}}),getRemote:async()=>rev?{revision:rev}:null,stillEnabled:()=>enabled,put:()=>{throw Error("unexpected write")},setBaseline:()=>{throw Error("unexpected baseline")}}),expected);
  }
});
test("disabling while metadata request is running prevents upload",async()=>{
  let enabled=true;
  const state={owner:"A",revision:"r1",digest:await digest({old:true})};
  assert.equal(await syncOnce({state,snapshot:()=>({new:true}),getSession:async()=>({user:{id:"A"}}),getRemote:async()=>{enabled=false;return {revision:"r1"}},stillEnabled:()=>enabled,put:()=>{throw Error("unexpected write")},setBaseline:()=>{throw Error("unexpected baseline")}}),"disabled");
});
test("UTF-8 capacity and corrupted metadata",async()=>{
  assert.equal(snapshotFits({text:"é".repeat(760000)}),false);
  assert.equal(snapshotFits({text:"hello"}),true);
  const state={owner:"a",revision:"r",digest:await digest("sample")};
  assert.deepEqual(parseSync(JSON.stringify(state)),state);
  assert.equal(parseSync("oops"),null);assert.equal(parseSync('{"owner":"a","revision":"r","digest":"x"}'),null);
});
test("late local edits keep the uploaded baseline, not the unsent data",async()=>{
  const state={owner:"A",revision:"r1",digest:await digest({notes:"old"})};
  let local={notes:"new"},baseline;
  await syncOnce({state,snapshot:()=>local,getSession:async()=>({user:{id:"A"}}),getRemote:async()=>({revision:"r1"}),stillEnabled:()=>true,put:async()=>{local={notes:"later"};return {revision:"r2"}},setBaseline:s=>baseline=s});
  assert.notEqual(baseline.digest,await digest(local));
});
