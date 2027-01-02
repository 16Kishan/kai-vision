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

import {uncertainWords,moveWordRanges} from './ocr.mjs';
test('review targets the right occurrence across lines without changing OCR text',()=>{
  const row=(token,score)=>['5',1,1,1,1,1,0,0,10,10,score,token].join('\t');
  const tsv=[row('CPU',97),row('CPU',30.1),row('time',65),row('slice',12)].join('\n');
  assert.deepEqual(uncertainWords('CPU CPU\ntime slice',tsv),[[4,7],[13,18]]);
  assert.deepEqual(uncertainWords('GPU CPU\ntime slice',tsv),[]);
  assert.deepEqual(uncertainWords('No metadata'),[]);
});
test('draft edits retire corrected words and move later review targets',()=>{
  const ranges=[[0,3],[4,7]];
  assert.deepEqual(moveWordRanges('one too','zero too',ranges),[[5,8]]);
  assert.deepEqual(moveWordRanges('one too','a one too',ranges),[[2,5],[6,9]]);
  assert.deepEqual(moveWordRanges('one too','too',ranges),[[0,3]]);
  assert.deepEqual(moveWordRanges('one too','',ranges),[]);
});

test('word crops retain the matching OCR pass after a draft edit and reject invalid boxes',()=>{
  const input={width:160,height:50};
  const tsv='5\t1\t1\t1\t1\t1\t120\t10\t40\t29\t41.3\tcache';
  const ranges=uncertainWords('cache',tsv,input);
  const [[a,b,source]]=moveWordRanges('cache','CPU cache',ranges);
  assert.deepEqual([a,b],[4,9]);
  assert.equal(source.input,input);
  assert.deepEqual([source.x,source.y,source.w,source.h],[120,10,40,29]);
  assert.deepEqual(uncertainWords('cache',tsv,{width:159,height:50}),[[0,5]]);
  assert.deepEqual(moveWordRanges('cache','cash',ranges),[]);
});

import {scanLayout} from "./ocr.mjs";
test("OCR search keeps valid word boxes in reading order with a bottom-left baseline",()=>{
  const rows=["5\t1\t1\t1\t1\t1\t10\t5\t50\t15\t95\tVirtual","5\t1\t1\t1\t1\t2\t64\t5\t35\t15\t92\tmemory"];
  const {content,viewport}=scanLayout([...rows,rows[0].replace("50","500")].join("\n"),100,80);
  assert.equal(content.items.map(i=>i.str).join(" "),"Virtual memory");
  assert.deepEqual(content.items[0].transform,[15,0,0,15,10,60]);
  assert.equal(viewport.height-content.items[0].transform[5],20);
  assert.equal(scanLayout("",100,80).content.items.length,0);
});
