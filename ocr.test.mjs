import test from "node:test";
import assert from "node:assert/strict";
import { rasterSize, cleanText, isImage, MAX_PIXELS, MAX_EDGE } from "./ocr.mjs";
test("OCR increases PDF resolution within its budget", () => {
  assert.deepEqual(rasterSize(600, 800, 2.5), {width:1500,height:2000,scale:2.5});
});
test("OCR caps both memory and raster dimensions", () => {
  for (const [w,h] of [[12000,8000],[100,80000],[9000,9000],[1e9,1e9]]) {
    const size = rasterSize(w,h,2.5);
    assert.ok(size.width * size.height <= MAX_PIXELS);
    assert.ok(Math.max(size.width,size.height) <= MAX_EDGE);
  }
});
test("OCR rejects invalid dimensions", () => {
  for (const n of [0,-1,NaN,Infinity]) assert.throws(()=>rasterSize(n,100));
});
test("OCR normalizes extracted whitespace and recognizes image formats", () => {
  assert.equal(cleanText("   CPU\n\t scheduling. "), "CPU scheduling.");
  assert.equal(cleanText(null), "");
  assert.equal(isImage({name:"lecture.JPG"}), true);
  assert.equal(isImage({name:"lecture.pdf"}), false);
});
import {selectScan} from "./ocr.mjs";
test("OCR retries need meaningful gains and enough text",()=>{
 const first={text:"Data structure notes",confidence:45};
 const better={text:"Data structure notes.",confidence:84};
 assert.equal(selectScan(first,better),better);
 assert.equal(selectScan(first,{text:"Data",confidence:98}),first);
 assert.equal(selectScan(first,{...better,confidence:46}),first);
 assert.equal(selectScan({text:"",confidence:0},better),better);
});

import {readingStrokes,previewAngle} from "./ocr.mjs";
test("scan strips highlight bands while preserving erasers and original vectors",()=>{
  const marker={marker:true},pen={marker:false},erase={erase:true},later={};
  const original=Object.freeze([marker,pen,erase,marker,later]);
  assert.deepEqual(readingStrokes(original),[pen,erase,later]);
  assert.equal(original.length,5);
  const lettering=[marker,erase],plain=[erase,pen];
  assert.equal(readingStrokes(lettering),lettering);
  assert.equal(readingStrokes(plain),plain);
});
test("preview straightens convincing mild slopes in either direction",()=>{
  for(const angle of [-.18,.18]){
    assert.equal(previewAngle(angle,130,100),angle);
    assert.equal(previewAngle(angle,105,100),0);
  }
  for(const angle of [0,.02,.65])assert.equal(previewAngle(angle,160,100),0);
});
