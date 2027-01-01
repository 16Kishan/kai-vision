import {test} from "node:test";
import assert from "node:assert/strict";
import {geometry,enclosed,validatePad,smoothInk,tidyShape} from "./pad-data.mjs";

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
