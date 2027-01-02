// OCR is lazy-loaded and entirely client-side. Never send the image or PDF to a service.
export const MAX_SCAN_PAGES = 20;
export const MAX_PIXELS = 6_000_000;
export const MAX_EDGE = 3000;

export function rasterSize(width, height, preferredScale = 1) {
  if (![width, height, preferredScale].every(n => Number.isFinite(n) && n > 0)) {
    throw new Error("Invalid image dimensions.");
  }
  const scale = Math.min(preferredScale, MAX_EDGE / width, MAX_EDGE / height,
    Math.sqrt(MAX_PIXELS / width / height));
  return { width: Math.max(1, Math.floor(width * scale)),
    height: Math.max(1, Math.floor(height * scale)), scale };
}

export function cleanText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

export function isImage(file) {
  return /\.(?:png|jpe?g|webp)$/i.test(file.name);
}

// Avoid trading a full scan for a confident reading of a single fragment.
export function selectScan(first,retry){
  const count=s=>s.text.match(/[\p{L}\d]/gu)?.length||0;
  const a=count(first),b=count(retry);
  return b && (!a || (b>=a*.8 && retry.confidence>=first.confidence+5))?retry:first;
}

const assets = new URL("./ocr-assets/", import.meta.url);
const asset = name => new URL(name, assets).href;
export async function createLocalOCR(progress, signal) {
  const { default: Tesseract } = await import("./ocr-assets/tesseract.mjs");
  signal?.throwIfAborted();
  let worker;
  let rejectWorker;
  const failure = new Promise((_, reject) => { rejectWorker = reject; });
  // Worker errors may otherwise leave a recognition promise unresolved.
  failure.catch(() => {});
  const abort = () => {
    rejectWorker(new DOMException("Import cancelled.", "AbortError"));
    void worker?.terminate();
  };
  signal?.addEventListener("abort", abort, { once: true });
  try {
    const loading = Tesseract.createWorker("eng", 1, {
      workerPath: asset("worker.min.js"),
      corePath: asset("tesseract-core-lstm.js"),
      langPath: assets.href,
      workerBlobURL: false,
      cacheMethod: "none",
      logger: message => progress?.(message.status, message.progress),
      errorHandler: rejectWorker
    });
    loading.then(value => { if (signal?.aborted) void value.terminate(); }).catch(() => {});
    worker = await Promise.race([loading, failure]);
    return {
      async recognize(canvas,withBoxes=false) {
        signal?.throwIfAborted();
        async function scan(mode){
          signal?.throwIfAborted();
          const {data}=await Promise.race([worker.recognize(canvas,{tessedit_pageseg_mode:mode},{text:true,tsv:withBoxes}),failure]);
          const text=data.text.split(/\n+/).map(cleanText).filter(Boolean).join("\n");
          return {text,confidence:Number.isFinite(data.confidence)?data.confidence:0,...(withBoxes?{tsv:data.tsv}:{})};
        }
        const first=await scan("3");
        if(first.text && first.confidence>=70)return first;
        progress?.("Retrying as a text block",0);
        return selectScan(first,await scan("6"));
      },
      async readWriting(prepared) {
        async function read(input,mode){
          signal?.throwIfAborted();
          const {data}=await Promise.race([worker.recognize(input,{tessedit_pageseg_mode:mode},{text:true,tsv:true}),failure]);
          const text=data.text.split(/\n+/).map(cleanText).filter(Boolean).join("\n");
          return {text,ranges:uncertainWords(text,data.tsv,input),confidence:/[a-z0-9]/i.test(text)?data.confidence:-1};
        }
        const input=prepared.render(prepared.angle);
        let best=await read(input,"6");
        if(best.confidence>=85)return best;
        const lines=inkRows(input);
        if(lines.length){
          const parts=[];
          for(const line of lines){
            let result=await read(line,"7");
            if(result.confidence<65){
              const raw=await read(line,"13");
              if(raw.confidence>result.confidence&&raw.text.length>=result.text.length*.6)result=raw;
            }
            parts.push(result);
          }
          const ranges=[];
          let text='';
          for(const part of parts){
            if(text)text+='\n';
            if(part.confidence<0){text+='[unclear]';continue}
            for(const [a,b,...source] of part.ranges)ranges.push([text.length+a,text.length+b,...source]);
            text+=part.text;
          }
          const score=parts.reduce((sum,p)=>sum+p.confidence,0)/parts.length;
          if(score>=best.confidence&&score>0&&text.length>=best.text.length*.65)
            best={text,ranges,confidence:Math.min(...parts.map(p=>p.confidence))};
        }
        if(best.confidence<65){
          const alt=await read(prepared.angle?prepared.render(0):input,"11");
          if(alt.confidence>best.confidence&&alt.text.length>=best.text.length*.8)best=alt;
        }
        return best;
      },
      async close() {
        signal?.removeEventListener("abort", abort);
        await worker.terminate();
      }
    };
  } catch (error) {
    signal?.removeEventListener("abort", abort);
    await worker?.terminate();
    throw error;
  }
}

export async function imageCanvas(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = rasterSize(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    return canvas;
  } finally { bitmap.close(); }
}

export async function pdfCanvas(page) {
  const base = page.getViewport({ scale: 1 });
  const { width, height, scale } = rasterSize(base.width, base.height, 2.5);
  const canvas = document.createElement("canvas");
  canvas.width = width; canvas.height = height;
  await page.render({ canvasContext: canvas.getContext("2d"),
    viewport: page.getViewport({ scale }), background: "white" }).promise;
  return canvas;
}

// Keep erasers in time order so obscured words stay erased. A marker-only
// selection may itself be lettering. Never mutate the notebook or its exports.
export function readingStrokes(lines){
  if(!lines.some(l=>l.marker)||!lines.some(l=>!l.marker&&!l.erase))return lines;
  return lines.filter(l=>l.erase||!l.marker);
}

// A single cloud preview needs stronger evidence than the local multi-pass
// reader. Avoid straightening diagrams and near-horizontal writing.
export function previewAngle(angle,best,flat){
  const degrees=Math.abs(angle)*180/Math.PI;
  return degrees>=3&&degrees<=18&&flat>0&&best>flat*1.12?angle:0;
}

// Work on a private copy. Estimate baseline angle from horizontal ink density.
export function prepareInk(source){
  const w=source.width,h=source.height;
  const canvas=document.createElement("canvas");
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext("2d");
  ctx.drawImage(source,0,0);
  const image=ctx.getImageData(0,0,w,h),pixels=image.data;
  const samples=[];
  let left=w,right=0,top=h,bottom=0,count=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=(y*w+x)*4;
    const visible=pixels[i+3]>60&&Math.min(pixels[i],pixels[i+1],pixels[i+2])<185;
    if(visible){
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
      if(count++%4===0)samples.push(y*w+x);
    }
    pixels[i]=pixels[i+1]=pixels[i+2]=visible?0:255;
    pixels[i+3]=255;
  }
  if(count<20)return null;
  ctx.putImageData(image,0,0);
  let angle=0,best=0,flat=0;
  const bins=new Uint32Array(w+h);
  const stride=Math.ceil(samples.length/25000);
  for(let deg=-45;deg<=45;deg++){
    const a=deg*Math.PI/180,s=Math.sin(a),c=Math.cos(a);
    bins.fill(0);
    let score=0;
    for(let n=0;n<samples.length;n+=stride){
      const p=samples[n];
      const k=Math.floor(((p%w)*s+Math.floor(p/w)*c+w)/3);
      score+=bins[k]++;
    }
    score*=1-Math.abs(deg)*.003;
    if(deg===0)flat=score;
    if(score>best){best=score;angle=a}
  }
  function render(a){
    const cos=Math.abs(Math.cos(a)),sin=Math.abs(Math.sin(a));
    const width=(right-left+1)*cos+(bottom-top+1)*sin+48;
    const height=(bottom-top+1)*cos+(right-left+1)*sin+48;
    const size=rasterSize(width,height,Math.min(2,1800/width));
    const out=document.createElement("canvas");
    out.width=size.width;out.height=size.height;
    const g=out.getContext("2d");
    g.fillStyle="white";g.fillRect(0,0,out.width,out.height);
    g.translate(out.width/2,out.height/2);g.scale(size.scale,size.scale);
    g.rotate(a);g.drawImage(canvas,-(left+right+1)/2,-(top+bottom+1)/2);
    return out;
  }
  return {angle,render,previewAngle:previewAngle(angle,best,flat)};
}

// Find separate baselines on the deskewed page. Ignore short blank gaps
// inside a letter and use the full-page reader for dense or complex layouts.
export function inkRows(input){
  const w=input.width,h=input.height;
  const pixels=input.getContext('2d').getImageData(0,0,w,h).data;
  const rows=[];
  for(let y=0;y<h;y++){
    let left=w,right=-1;
    for(let x=0;x<w;x++)if(pixels[(y*w+x)*4]<150){
      left=Math.min(left,x);right=x;
    }
    if(right<left)continue;
    let row=rows.at(-1);
    if(!row||y-row.bottom>Math.max(7,Math.round(h*.012))){
      row={top:y,left,right};rows.push(row);
    }
    row.left=Math.min(row.left,left);
    row.right=Math.max(row.right,right);
    row.bottom=y;
  }
  const bands=rows.filter(r=>r.right-r.left>=10&&r.bottom-r.top>=6);
  if(!bands.length||bands.length>10)return [];
  return bands.map(({left,right,top,bottom})=>{
    const width=right-left+1,height=bottom-top+1;
    const scale=Math.min(2,86/height,1750/width);
    const out=document.createElement('canvas');
    out.width=Math.ceil(width*scale)+48;out.height=Math.ceil(height*scale)+40;
    const g=out.getContext('2d');
    g.fillStyle='white';g.fillRect(0,0,out.width,out.height);
    g.drawImage(input,left,top,width,height,24,20,width*scale,height*scale);
    return out;
  });
}

// Match word-level TSV to the actual draft. Never substitute the engine's
// spelling or attach a confidence to the wrong occurrence of a repeated word.
export function uncertainWords(text,tsv,input){
  const tokens=text.matchAll(/\S+/g),ranges=[];
  for(const row of (tsv||'').split(/\r?\n/)){
    const cols=row.split('\t');
    if(cols[0]!=='5'||!cols[11]?.trim())continue;
    const token=tokens.next().value;
    if(!token||token[0]!==cols[11].trim())break;
    const confidence=Number(cols[10]);
    if(cols[10]?.trim()&&confidence>=0&&confidence<65){
      const range=[token.index,token.index+token[0].length];
      // Retain the actual winning pass, including its rotation or row scaling.
      const [x,y,w,h]=cols.slice(6,10).map(Number);
      if(input&&[x,y,w,h].every(Number.isInteger)&&x>=0&&y>=0&&w>0&&h>0&&
         x+w<=input.width&&y+h<=input.height)range.push({input,x,y,w,h});
      ranges.push(range);
    }
  }
  return ranges;
}

// Keep unchanged words on either side of an edit. Corrected words leave
// the review queue, including when a paste replaces several words at once.
export function moveWordRanges(before,after,ranges){
  if(before===after||!ranges.length)return ranges;
  let start=0,end=before.length;
  const delta=after.length-before.length;
  while(start<Math.min(before.length,after.length)&&before[start]===after[start])start++;
  while(end>start&&end+delta>start&&before[end-1]===after[end+delta-1])end--;
  return ranges.flatMap(([a,b,...source])=>b<=start?[[a,b,...source]]:a>=end?[[a+delta,b+delta,...source]]:[]);
}


// Only render the requested word, with a little context for connected strokes.
export function wordPreview({input,x,y,w,h}){
  const pad=Math.max(4,Math.ceil(h*.23));
  const left=Math.max(0,x-pad),top=Math.max(0,y-pad);
  const width=Math.min(input.width,x+w+pad)-left;
  const height=Math.min(input.height,y+h+pad)-top;
  const scale=Math.min(3,200/height,960/width);
  const out=document.createElement('canvas');
  out.width=Math.max(1,Math.round(width*scale));
  out.height=Math.max(1,Math.round(height*scale));
  out.getContext('2d').drawImage(input,left,top,width,height,0,0,out.width,out.height);
  return out;
}

// Use top-left raster coordinates, including the page rotation already applied by PDF.js.
export function scanLayout(tsv,width,height){
  const items=[];
  for(const row of (tsv||"").split(/\r?\n/)){
    const cols=row.split("\t"),str=cols[11]?.trim();
    if(cols[0]!=="5"||!str)continue;
    const [x,y,w,h]=cols.slice(6,10).map(Number);
    if(![x,y,w,h].every(Number.isInteger)||x<0||y<0||w<=0||h<=0||x+w>width||y+h>height)continue;
    items.push({str,hasEOL:true,width:w,fontName:"scan",transform:[h,0,0,h,x,height-y-h]});
  }
  return {content:{items,styles:{scan:{ascent:1}}},viewport:{width,height,scale:1,transform:[1,0,0,-1,0,height]}};
}
