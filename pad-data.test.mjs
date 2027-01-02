import {test} from "node:test";
import assert from "node:assert/strict";
import {geometry,enclosed,validatePad,smoothInk,tidyShape,strokeHit,visibleRuns,shiftInk,inkWindow,rulerEnd} from "./pad-data.mjs";

test("shapes stay editable as notebook strokes and lasso catches crossing lines",()=>{
  const line={color:"#123456",width:7,erase:false,points:geometry("line",[0,20],[100,20])};
  const oval={...line,points:geometry("oval",[200,200],[300,300])};
  const path=geometry("box",[40,10],[60,30]);
  assert.deepEqual(enclosed([line,oval,{...line,erase:true}],path),[line]);
  const book={list:[{title:"OS",text:"",log:[],lines:[line,oval]}]};
  assert.deepEqual(validatePad(book),book);
  for(const width of [0,1.5,13]){line.width=width;assert.throws(()=>validatePad(book))}
});

test("smoothing retains pressure, endpoints, dots and sharp corners",()=>{
  const path=[[0,0,.2],[5,2,.7],[10,0,.4],[10,8,.6]];
  const result=smoothInk(path);
  assert.ok(result[1][1]<2);
  assert.equal(path[1][1],2);
  assert.deepEqual(result.map(p=>p[2]),path.map(p=>p[2]));
  for(const i of [0,2,3])assert.deepEqual(result[i],path[i]);
  assert.deepEqual(smoothInk([path[0]]),[path[0]]);
});
test("shape fitting distinguishes open lines, boxes, ellipses and handwriting",()=>{
  assert.deepEqual(tidyShape([[0,0,.5],[40,2,.6],[80,0,.4]]),geometry("line",[0,0],[80,0]));
  const box=[[0,1,.4],[99,0,.4],[100,60,.6],[1,59,.4],[0,2,.4]];
  assert.deepEqual(tidyShape(box),geometry("box",[0,0],[100,60]));
  const oval=geometry("oval",[10,10],[150,95]).map(([x,y,p],i)=>[x+Math.sin(i),y,p]);
  assert.notEqual(tidyShape(oval),oval);
  const text=[[0,0,.5],[10,35,.5],[20,0,.5],[30,35,.5],[40,0,.5]];
  assert.equal(tidyShape(text),text);
});

test("object eraser hits fast crossings and dots without deleting distant strokes",()=>{
  const l={points:geometry('line',[0,50],[200,50]),width:4};
  assert.ok(strokeHit(l,[100,0],[100,100],2));
  assert.ok(strokeHit({...l,points:[[10,50,.4]]},[10,50],[10,50],2));
  assert.equal(strokeHit(l,[100,0],[100,42],2),false);
});
test("copying across an erased gap does not replay the eraser",()=>{
  const l={erase:false,color:'#ababab',points:geometry('line',[0,50],[200,50]),width:4};
  const mask={erase:true,width:5,points:geometry('line',[100,0],[100,100])};
  const moved=shiftInk(visibleRuns(l,[mask]),10,20);
  assert.equal(moved.length,2);
  assert.ok(moved.every(x=>!x.erase));
  assert.ok(moved[0].points.at(-1)[0]<90&&moved[1].points[0][0]>130);
  assert.equal(moved[0].points[0][1],70);
  assert.equal(l.points[0][1],50);
});

test("visible ink surface follows display density with bounded memory",()=>{
  assert.deepEqual(inkWindow(1024,768,2),[2048,1536]);
  assert.deepEqual(inkWindow(1366,1024,2),[2732,2048]);
  const [w,h]=inkWindow(3840,2160,3);
  assert.ok(w*h<=8000000&&w<=4096&&h<=4096);
});
test("ruler snaps to 15 degree steps and clips to paper",()=>{
  const [x,y]=rulerEnd([100,100],[400,105]);
  assert.equal(y,100);
  assert.ok(x>=400);
  const [u,v]=rulerEnd([400,400],[2100,2100]);
  assert.equal(v,960);
  assert.ok(Math.abs(u-v)<.001);
});

import {penSample,rejectTouch} from "./pad-data.mjs";
test("pressure smoothing preserves pen location, responds to travel and avoids lift blobs",()=>{
  const start=[2,5,.2],next=[3,5,.9];
  assert.equal(penSample(null,start,1),start);
  assert.equal(penSample(start,next,0),next);
  const smooth=penSample(start,next,1),strong=penSample(start,next,2);
  assert.deepEqual(smooth.slice(0,2),next.slice(0,2));
  assert.ok(.2<strong[2]&&strong[2]<smooth[2]&&smooth[2]<.9);
  assert.ok(penSample(start,[15,5,.9],1)[2]>smooth[2]);
  assert.deepEqual(penSample(start,[5,6,.5],1,true),[5,6,.2]);
  assert.deepEqual(penSample(start,[5,6,.2],2),[5,6,.2]);
});
test("palm guard rejects wide or recent touches without blocking pen or deliberate pan",()=>{
  const finger={pointerType:"touch",width:8,height:9};
  assert.equal(rejectTouch(finger,false,349,false,false),true);
  assert.equal(rejectTouch(finger,false,350,false,false),false);
  assert.equal(rejectTouch(finger,false,500,true,false),true);
  assert.equal(rejectTouch(finger,false,15,true,true),false);
  assert.equal(rejectTouch(finger,true,500,false,true),true);
  for(const [width,height] of [[72,12],[32,39],[45,40]]){
    assert.equal(rejectTouch({...finger,width,height},false,1200,false,false),true);
    assert.equal(rejectTouch({pointerType:"pen",width,height},false,1,true,false),false);
  }
});
