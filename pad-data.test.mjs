import {test} from "node:test";
import assert from "node:assert/strict";
import {geometry,enclosed,validatePad} from "./pad-data.mjs";

test("shapes stay editable as notebook strokes and lasso catches crossing lines",()=>{
  const line={color:"#123456",width:7,erase:false,points:geometry("line",[0,20],[100,20])};
  const oval={...line,points:geometry("oval",[200,200],[300,300])};
  const path=geometry("box",[40,10],[60,30]);
  assert.deepEqual(enclosed([line,oval,{...line,erase:true}],path),[line]);
  const book={list:[{title:"OS",text:"",log:[],lines:[line,oval]}]};
  assert.deepEqual(validatePad(book),book);
  for(const width of [0,1.5,13]){line.width=width;assert.throws(()=>validatePad(book))}
});
